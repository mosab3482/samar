import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { badRequest, forbidden, notFound } from "../utils/errors.js";
import { sameId, toId } from "../utils/ids.js";
import { areFriends, hasBlocked } from "./relationships.js";
import { memberOf } from "./serialize.js";

/** The only way to reach a conversation on behalf of someone. Not a member means it does not exist. */
export async function loadConversation(userId, conversationId) {
  const conversation = await Conversation.findOne({ _id: toId(conversationId), "members.user": userId }).lean();
  if (!conversation) throw notFound("Conversation not found");
  return conversation;
}

export async function loadGroup(userId, conversationId, { admin = false } = {}) {
  const conversation = await loadConversation(userId, conversationId);
  if (conversation.type !== "group") throw badRequest("NOT_A_GROUP", "This is not a group");
  if (admin && memberOf(conversation, userId).role !== "admin") throw forbidden("ADMINS_ONLY", "Only admins can do this");
  return conversation;
}

/** A filter for the messages this member may see. */
export function visibleMessages(conversation, userId) {
  const { joinedAt } = memberOf(conversation, userId);
  return {
    conversation: conversation._id,
    deletedFor: { $ne: userId },
    ...(joinedAt && { createdAt: { $gte: joinedAt } }),
  };
}

export async function loadMessage(userId, messageId) {
  const _id = toId(messageId);
  const found = await Message.findById(_id).select("conversation").lean();
  if (!found) throw notFound("Message not found");
  const conversation = await loadConversation(userId, String(found.conversation));
  const message = await Message.findOne({ $and: [{ _id }, visibleMessages(conversation, userId)] }).lean();
  if (!message) throw notFound("Message not found");
  return { message, conversation };
}

/** Why this member cannot write here, or null when they can. */
export async function sendBlocker(viewer, conversation) {
  if (conversation.type === "group") return null;
  const peerId = conversation.members.find((member) => !sameId(member.user, viewer._id))?.user;
  const peer = await User.findById(peerId).select("blocked").lean();
  return directBlocker(viewer, peer, peer && (await areFriends(viewer._id, peer._id)));
}

export function directBlocker(viewer, peer, friends) {
  if (!peer) return "UNAVAILABLE";
  if (hasBlocked(viewer, peer._id)) return "BLOCKED_BY_ME";
  if (hasBlocked(peer, viewer._id)) return "UNAVAILABLE";
  return friends ? null : "NOT_FRIENDS";
}

export async function assertCanSend(viewer, conversation) {
  const reason = await sendBlocker(viewer, conversation);
  if (reason) throw forbidden(reason, "You cannot send messages here");
}
