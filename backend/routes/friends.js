import { Router } from "express";
import Friendship from "../models/Friendship.js";
import { endCallBetween } from "../realtime/calls.js";
import { emitTo } from "../realtime/hub.js";
import { broadcast, describeOne, openDirect } from "../services/conversations.js";
import { findPerson, relationTo } from "../services/people.js";
import { PERSON_FIELDS, hasBlocked, presenceFor } from "../services/relationships.js";
import { publicUser } from "../services/serialize.js";
import { HttpError, notFound } from "../utils/errors.js";
import { pairKey, sameId, toId } from "../utils/ids.js";
import { personSchema } from "../utils/schemas.js";

const sync = (...ids) => emitTo(ids.map(String), "sync", { topics: ["friends", "conversations"] });

async function accept(friendship) {
  await Friendship.updateOne({ _id: friendship._id }, { $set: { status: "accepted" } });
  const conversation = await openDirect(friendship.requester, friendship.recipient);
  await broadcast(conversation._id);
  sync(friendship.requester, friendship.recipient);
  return conversation;
}

export default function friendRoutes(limits) {
  const router = Router();

  router.get("/", async (req, res) => {
    const me = req.user._id;
    const friendships = await Friendship.find({ $or: [{ requester: me }, { recipient: me }] })
      .sort({ createdAt: -1 })
      .populate("requester recipient", PERSON_FIELDS)
      .lean();
    const known = friendships.filter((f) => f.requester && f.recipient);
    const other = (f) => (sameId(f.requester._id, me) ? f.recipient : f.requester);
    const pending = known.filter((f) => f.status === "pending");
    const request = (f) => ({ id: String(f._id), user: publicUser(other(f)), createdAt: f.createdAt });

    const accepted = [...new Map(known.filter((f) => f.status !== "pending").map((f) => [String(other(f)._id), other(f)])).values()];
    const presenceOf = await presenceFor(req.user, accepted);
    res.json({
      friends: accepted.map((user) => ({ ...publicUser(user), ...presenceOf(user) })),
      incoming: pending.filter((f) => sameId(f.recipient._id, me) && !hasBlocked(req.user, f.requester._id)).map(request),
      outgoing: pending.filter((f) => sameId(f.requester._id, me)).map(request),
    });
  });

  // Shows who it is before anything is sent.
  router.get("/find", limits.findPerson, async (req, res) => {
    const person = await findPerson(req.user, personSchema.parse(req.query));
    res.json({ user: publicUser(person), relation: await relationTo(req.user, person) });
  });

  router.post("/requests", limits.findPerson, async (req, res) => {
    const me = req.user;
    const other = await findPerson(me, personSchema.parse(req.body));
    if (sameId(other._id, me._id)) throw new HttpError(400, "SELF", "This is you");
    if (hasBlocked(me, other._id)) throw new HttpError(409, "BLOCKED_BY_ME", "You blocked this person");

    const existing = await Friendship.findOne({ pairKey: pairKey(me._id, other._id) }).lean();
    if (existing?.status === "accepted") throw new HttpError(409, "ALREADY_FRIENDS", "You are already friends");
    if (existing && sameId(existing.recipient, me._id)) {
      const conversation = await accept(existing);
      return res.json({ status: "accepted", conversation: await describeOne(me, conversation) });
    }
    if (existing) throw new HttpError(409, "ALREADY_SENT", "Your request is waiting for an answer");

    let request;
    try {
      request = await Friendship.create({ requester: me._id, recipient: other._id });
    } catch (error) {
      if (error.code === 11000) throw new HttpError(409, "ALREADY_SENT", "Your request is waiting for an answer");
      throw error;
    }
    const payload = { id: String(request._id), createdAt: request.createdAt };
    res.status(201).json({ status: "pending", request: { ...payload, user: publicUser(other) } });
    emitTo(String(other._id), "friend:request", { ...payload, user: publicUser(me) });
    sync(me._id, other._id);
  });

  router.post("/requests/:id/accept", async (req, res) => {
    const friendship = await Friendship.findOne({
      _id: toId(req.params.id), recipient: req.user._id, status: "pending",
    }).lean();
    if (!friendship) throw notFound("Request not found");
    const conversation = await accept(friendship);
    res.json({ conversation: await describeOne(req.user, conversation) });
  });

  // Declines a request you received, or withdraws one you sent.
  router.delete("/requests/:id", async (req, res) => {
    const me = req.user._id;
    const friendship = await Friendship.findOneAndDelete({
      _id: toId(req.params.id), status: "pending", $or: [{ requester: me }, { recipient: me }],
    }).lean();
    if (!friendship) throw notFound("Request not found");
    res.json({ ok: true });
    sync(friendship.requester, friendship.recipient);
  });

  router.delete("/:userId", async (req, res) => {
    const me = req.user._id;
    const other = toId(req.params.userId);
    await Friendship.deleteMany({
      status: "accepted", $or: [{ requester: me, recipient: other }, { requester: other, recipient: me }],
    });
    res.json({ ok: true });
    endCallBetween(me, other);
    sync(me, other);
  });

  return router;
}
