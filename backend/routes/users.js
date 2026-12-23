import { Router } from "express";
import { avatarFile } from "../middlewares/upload.js";
import User from "../models/User.js";
import { endCallBetween } from "../realtime/calls.js";
import { emitTo } from "../realtime/hub.js";
import { storeAvatar } from "../services/avatars.js";
import { deleteAvatar } from "../services/files.js";
import { friendIds } from "../services/relationships.js";
import { ownUser, publicUser } from "../services/serialize.js";
import { HttpError, badRequest, forbidden, notFound } from "../utils/errors.js";
import generateUniqueCode from "../utils/generateUniqueCode.js";
import { sameId, toId } from "../utils/ids.js";
import { profileSchema, statusAudienceSchema } from "../utils/schemas.js";

export default function userRoutes(limits) {
  const router = Router();

  const save = async (req, res, changes) => {
    const user = await User.findByIdAndUpdate(req.user._id, { $set: changes }, { returnDocument: "after" });
    res.json({ user: ownUser(user) });
    emitTo(String(user._id), "sync", { topics: ["me", "conversations"] });
    emitTo(await friendIds(user._id), "sync", { topics: ["friends", "conversations"] });
  };

  // Changing the username is slowed down, so that it cannot be used to test which names are taken.
  const slowRenames = (req, res, next) => (req.body?.username === undefined ? next() : limits.account(req, res, next));

  router.patch("/me", slowRenames, async (req, res) => {
    const { privacy, ...changes } = profileSchema.parse(req.body);
    if (changes.username && req.user.demo) throw forbidden("DEMO_ONLY", "A trial keeps its username");
    for (const [key, value] of Object.entries(privacy ?? {})) changes[`privacy.${key}`] = value;
    try {
      await save(req, res, changes);
    } catch (error) {
      if (error.code === 11000) throw new HttpError(409, "USERNAME_TAKEN", "This username is taken");
      throw error;
    }
  });

  router.put("/me/status-audience", async (req, res) => {
    const friends = await friendIds(req.user._id);
    const { hiddenFrom } = statusAudienceSchema.parse(req.body);
    const statusHiddenFrom = [...new Set(hiddenFrom)].filter((id) => friends.includes(id));
    const user = await User.findByIdAndUpdate(req.user._id, { $set: { statusHiddenFrom } }, { returnDocument: "after" });
    res.json({ user: ownUser(user) });
    emitTo([String(user._id), ...friends], "sync", { topics: ["statuses"] });
  });

  router.put("/me/avatar", limits.account, avatarFile, async (req, res) => {
    const avatar = await storeAvatar(req.file, req.user);
    await save(req, res, { avatar });
    await deleteAvatar(req.user.avatar);
  });

  router.delete("/me/avatar", async (req, res) => {
    await save(req, res, { avatar: "" });
    await deleteAvatar(req.user.avatar);
  });

  router.post("/me/connect-code", limits.account, async (req, res) => {
    await save(req, res, { connectCode: await generateUniqueCode() });
  });

  router.get("/blocked", async (req, res) => {
    const users = await User.find({ _id: { $in: req.user.blocked } }).lean();
    res.json({ users: users.map(publicUser) });
  });

  const announceBlock = (me, other) => {
    for (const id of [me, other]) emitTo(String(id), "sync", { topics: ["friends", "conversations"] });
  };

  router.post("/:id/block", async (req, res) => {
    const id = toId(req.params.id);
    if (sameId(id, req.user._id)) throw badRequest("SELF", "You cannot block yourself");
    if (!(await User.exists({ _id: id }))) throw notFound("User not found");
    await User.updateOne({ _id: req.user._id }, { $addToSet: { blocked: id } });
    res.json({ ok: true });
    endCallBetween(req.user._id, id);
    announceBlock(req.user._id, id);
  });

  router.delete("/:id/block", async (req, res) => {
    const id = toId(req.params.id);
    await User.updateOne({ _id: req.user._id }, { $pull: { blocked: id } });
    res.json({ ok: true });
    announceBlock(req.user._id, id);
  });

  return router;
}
