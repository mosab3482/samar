import { Router } from "express";
import { avatarFile, messageFiles } from "../middlewares/upload.js";
import { storeAvatar } from "../services/avatars.js";
import { loadConversation, loadGroup } from "../services/conversationAccess.js";
import * as conversations from "../services/conversations.js";
import { deleteAvatar } from "../services/files.js";
import { answer } from "../services/demo.js";
import * as messages from "../services/messages.js";
import {
  groupSchema, groupUpdateSchema, historySchema, mediaSchema, membersSchema, messageSchema, roleSchema, settingsSchema,
} from "../utils/schemas.js";

const ok = (res) => res.json({ ok: true });

export default function conversationRoutes(limits) {
  const router = Router();

  router.get("/", async (req, res) => {
    res.json({ conversations: await conversations.listConversations(req.user) });
  });

  router.post("/groups", limits.account, async (req, res) => {
    const group = await conversations.createGroup(req.user, groupSchema.parse(req.body));
    res.status(201).json({ conversation: await conversations.describeOne(req.user, group) });
  });

  router.patch("/:id", async (req, res) => {
    await conversations.updateGroup(req.user, req.params.id, groupUpdateSchema.parse(req.body));
    ok(res);
  });

  const adminOnly = async (req, res, next) => {
    req.conversation = await loadGroup(req.user._id, req.params.id, { admin: true });
    next();
  };

  router.put("/:id/avatar", adminOnly, limits.account, avatarFile, async (req, res) => {
    const avatar = await storeAvatar(req.file, req.user);
    await conversations.updateGroup(req.user, req.params.id, { avatar });
    await deleteAvatar(req.conversation.avatar);
    ok(res);
  });

  router.post("/:id/members", async (req, res) => {
    await conversations.addMembers(req.user, req.params.id, membersSchema.parse(req.body).memberIds);
    ok(res);
  });

  router.delete("/:id/members/:userId", async (req, res) => {
    await conversations.removeMember(req.user, req.params.id, req.params.userId);
    ok(res);
  });

  router.patch("/:id/members/:userId", async (req, res) => {
    await conversations.setRole(req.user, req.params.id, req.params.userId, roleSchema.parse(req.body).role);
    ok(res);
  });

  router.post("/:id/leave", async (req, res) => {
    await conversations.leaveGroup(req.user, req.params.id);
    ok(res);
  });

  // Everything below needs membership only. It runs before uploads are read into memory.
  const member = async (req, res, next) => {
    req.conversation = await loadConversation(req.user._id, req.params.id);
    next();
  };

  router.patch("/:id/settings", member, async (req, res) => {
    await conversations.updateSettings(req.user, req.conversation, settingsSchema.parse(req.body));
    ok(res);
  });

  router.get("/:id/messages", member, async (req, res) => {
    res.json(await messages.listMessages(req.user, req.conversation, historySchema.parse(req.query)));
  });

  router.post("/:id/messages", limits.send, member, ...messageFiles, async (req, res) => {
    const input = messageSchema.parse(req.body ?? {});
    const message = await messages.sendMessage(req.user, req.conversation, input, req.files);
    res.status(201).json({ message });
    void answer(req.user, req.conversation);
  });

  router.get("/:id/media", member, async (req, res) => {
    res.json({ messages: await messages.listMedia(req.user, req.conversation, mediaSchema.parse(req.query).kind) });
  });

  router.get("/:id/pins", member, async (req, res) => {
    res.json({ messages: await messages.listPins(req.user, req.conversation) });
  });

  router.put("/:id/pins/:messageId", member, async (req, res) => {
    await messages.pinMessage(req.user, req.conversation, req.params.messageId);
    ok(res);
  });

  router.delete("/:id/pins/:messageId", member, async (req, res) => {
    await messages.unpinMessage(req.user, req.conversation, req.params.messageId);
    ok(res);
  });

  return router;
}
