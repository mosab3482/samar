import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import { emitTo } from "../realtime/hub.js";
import { badRequest, forbidden, notFound } from "../utils/errors.js";
import { sameId, toId } from "../utils/ids.js";
import { assertCanSend, loadConversation, loadMessage, visibleMessages } from "./conversationAccess.js";
import { assertRoomFor, deleteFile, deleteUnusedFiles, detect, saveFile } from "./files.js";
import { assertCanShare } from "./people.js";
import { MESSAGE_POPULATE, memberOf, serializeMessage } from "./serialize.js";

const PAGE_SIZE = 30;
const REACH_LIMIT = 2000;
const MAX_PINS = 20;
const NEWEST_FIRST = { createdAt: -1, _id: -1 };

/** Everyone in the conversation who is allowed to see this message. */
const audience = (conversation, message) =>
  conversation.members
    .filter((member) => !member.joinedAt || member.joinedAt <= message.createdAt)
    .map((member) => String(member.user))
    .filter((id) => !(message.deletedFor ?? []).some((hidden) => sameId(hidden, id)));

const present = async (id) => serializeMessage(await Message.findById(id).populate(MESSAGE_POPULATE).lean());

async function publish(conversation, saved, event) {
  const message = await present(saved._id);
  emitTo(audience(conversation, saved), event, { message });
  return message;
}

async function store(conversation, fields) {
  const saved = await Message.create({ conversation: conversation._id, ...fields });
  const { matchedCount } = await Conversation.updateOne({ _id: conversation._id }, { $max: { lastActivityAt: saved.createdAt } });
  if (!matchedCount) {
    // The conversation was erased while this was being written, and nothing may outlive it.
    await Message.deleteOne({ _id: saved._id });
    throw notFound("Conversation not found");
  }
  return publish(conversation, saved, "message:new");
}

export const postSystemMessage = (conversation, actor, system) =>
  store(conversation, { sender: actor._id, type: "system", system });

/** Leaves a line in the chat about a call that has ended. */
export const postCall = (conversation, callerId, call) => store(conversation, { sender: callerId, type: "call", call });

export async function sendMessage(sender, conversation, input, uploads = []) {
  const { content, replyTo, clientId, contactId, status, files: details = [] } = input;
  await assertCanSend(sender, conversation);
  if (contactId) await assertCanShare(sender, contactId);
  if (!content && !uploads.length && !contactId) throw badRequest("EMPTY_MESSAGE", "Write something first");

  if (replyTo) {
    const quoted = await Message.exists({ $and: [{ _id: toId(replyTo) }, visibleMessages(conversation, sender._id)] });
    if (!quoted) throw notFound("Message not found");
  }

  const repeated = clientId && (await Message.findOne({ sender: sender._id, clientId }).select("_id conversation").lean());
  if (repeated) return present(repeated._id);

  await assertRoomFor(sender, uploads);
  const attachments = [];
  try {
    for (const [i, upload] of uploads.entries()) {
      const { voice, duration, waveform, width, height } = details[i] ?? {};
      const { kind, mime } = detect(upload.buffer, { voice });
      const { id, name } = await saveFile(upload.buffer, {
        name: upload.originalname, mime, usage: "message", owner: sender._id,
      });
      attachments.push({
        file: id, kind, mime, name, size: upload.size,
        ...(kind === "image" && { width, height }),
        ...(kind === "voice" && { duration, waveform }),
      });
    }
    return await store(conversation, { sender: sender._id, content, attachments, replyTo, clientId, contact: contactId, status });
  } catch (error) {
    await Promise.all(attachments.map((attachment) => deleteFile(attachment.file)));
    // Two copies of the same retry arrived together: the first one won.
    const winner = error.code === 11000 && (await Message.findOne({ sender: sender._id, clientId }).lean());
    if (winner) return present(winner._id);
    throw error;
  }
}

const assertActive = (message) => {
  // Messages from YoyaChat have no type.
  if (["system", "call"].includes(message.type) || message.deletedAt) throw badRequest("NOT_EDITABLE", "This message cannot be changed");
};

export async function editMessage(actor, messageId, content) {
  const { message, conversation } = await loadMessage(actor._id, messageId);
  if (!sameId(message.sender, actor._id)) throw forbidden("NOT_AUTHOR", "You can only edit your own messages");
  assertActive(message);
  if (!content && !message.attachments.length && !message.contact) throw badRequest("EMPTY_MESSAGE", "Write something first");
  await assertCanSend(actor, conversation);
  if (content !== message.content) {
    await Message.updateOne({ _id: message._id, deletedAt: null }, { $set: { content, editedAt: new Date() } });
  }
  return publish(conversation, message, "message:updated");
}

export async function setReaction(actor, messageId, emoji) {
  const { message, conversation } = await loadMessage(actor._id, messageId);
  assertActive(message);
  await assertCanSend(actor, conversation);
  const { _id } = message;
  if (!emoji) {
    await Message.updateOne({ _id }, { $pull: { reactions: { user: actor._id } } });
  } else {
    const replaced = await Message.updateOne(
      { _id, "reactions.user": actor._id },
      { $set: { "reactions.$.emoji": emoji } },
    );
    if (!replaced.matchedCount) {
      await Message.updateOne(
        { _id, "reactions.user": { $ne: actor._id } },
        { $push: { reactions: { user: actor._id, emoji } } },
      );
    }
  }
  return publish(conversation, message, "message:updated");
}

export async function deleteForMe(actor, messageId) {
  const { message, conversation } = await loadMessage(actor._id, messageId);
  await Message.updateOne({ _id: message._id }, { $addToSet: { deletedFor: actor._id } });
  emitTo(String(actor._id), "message:hidden", {
    conversationId: String(conversation._id),
    messageId: String(message._id),
  });
}

export async function deleteForEveryone(actor, messageId) {
  const { message, conversation } = await loadMessage(actor._id, messageId);
  const isGroupAdmin = conversation.type === "group" && memberOf(conversation, actor._id).role === "admin";
  if (!sameId(message.sender, actor._id) && !isGroupAdmin) {
    throw forbidden("NOT_AUTHOR", "You can only delete your own messages for everyone");
  }
  assertActive(message);
  await Message.updateOne(
    { _id: message._id },
    {
      $set: { content: "", attachments: [], reactions: [], deletedAt: new Date() },
      $unset: { replyTo: 1, contact: 1, status: 1 },
    },
  );
  await deleteUnusedFiles(message.attachments.map((attachment) => attachment.file));
  if (conversation.pinnedMessages.some((id) => sameId(id, message._id))) await unpin(conversation, message._id);
  return publish(conversation, message, "message:updated");
}

export async function forwardMessage(actor, messageId, conversationIds) {
  const { message } = await loadMessage(actor._id, messageId);
  assertActive(message);
  const targets = await Promise.all([...new Set(conversationIds)].map((id) => loadConversation(actor._id, id)));
  await Promise.all(targets.map((target) => assertCanSend(actor, target)));
  const { content, attachments, contact } = message;
  if (contact) await assertCanShare(actor, contact);
  return Promise.all(
    targets.map((target) => store(target, { sender: actor._id, content, attachments, contact, forwarded: true })),
  );
}

const encodeCursor = (message) => `${message.createdAt.getTime()}_${message._id}`;

function olderThan(cursor) {
  const [, time, id] = /^(\d{1,15})_([a-f\d]{24})$/i.exec(cursor) ?? [];
  if (!id) throw badRequest("BAD_CURSOR", "This page does not exist");
  const createdAt = new Date(Number(time));
  return { $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: toId(id) } }] };
}

/**
 * One page of history, oldest first. With `through`, the page grows until it includes that message
 * and a little of what came before it, so the reader can jump straight to it.
 */
export async function listMessages(viewer, conversation, { cursor, through }) {
  const filters = [visibleMessages(conversation, viewer._id)];
  if (cursor) filters.push(olderThan(cursor));

  let size = PAGE_SIZE;
  if (through) {
    const target = await Message.findOne({ $and: [{ _id: toId(through) }, filters[0]] }).select("createdAt").lean();
    if (!target) throw notFound("Message not found");
    const distance = await Message.countDocuments({ $and: [...filters, { createdAt: { $gte: target.createdAt } }] });
    if (distance > REACH_LIMIT) throw badRequest("TOO_FAR", "This message is too far back");
    size = Math.max(PAGE_SIZE, distance + 10);
  }

  const found = await Message.find({ $and: filters }).sort(NEWEST_FIRST).limit(size + 1).populate(MESSAGE_POPULATE).lean();
  const page = found.slice(0, size);
  return {
    messages: page.map(serializeMessage).reverse(),
    nextCursor: found.length > size ? encodeCursor(page.at(-1)) : null,
  };
}

export async function searchMessages(viewer, { q, conversationId }) {
  const conversations = conversationId
    ? [await loadConversation(viewer._id, conversationId)]
    : await Conversation.find({ "members.user": viewer._id }).lean();
  if (!conversations.length) return [];
  const literal = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found = await Message.find({
    $and: [
      { $or: conversations.map((conversation) => visibleMessages(conversation, viewer._id)) },
      { content: { $regex: literal, $options: "i" }, deletedAt: null, type: { $ne: "system" } },
    ],
  })
    .sort(NEWEST_FIRST)
    .limit(40)
    .populate(MESSAGE_POPULATE)
    .lean();
  return found.map(serializeMessage);
}

export async function listMedia(viewer, conversation, kind) {
  const found = await Message.find({
    $and: [visibleMessages(conversation, viewer._id), { "attachments.kind": kind, deletedAt: null }],
  })
    .sort(NEWEST_FIRST)
    .limit(60)
    .populate(MESSAGE_POPULATE)
    .lean();
  return found.map(serializeMessage);
}

export async function listPins(viewer, conversation) {
  const found = await Message.find({
    $and: [visibleMessages(conversation, viewer._id), { _id: { $in: conversation.pinnedMessages }, deletedAt: null }],
  })
    .populate(MESSAGE_POPULATE)
    .lean();
  const order = conversation.pinnedMessages.map(String);
  return found.sort((a, b) => order.indexOf(String(b._id)) - order.indexOf(String(a._id))).map(serializeMessage);
}

async function announcePins(conversationId) {
  const conversation = await Conversation.findById(conversationId).lean();
  await Promise.all(
    conversation.members.map(async (member) =>
      emitTo(String(member.user), "conversation:pins", {
        conversationId: String(conversation._id),
        messages: await listPins({ _id: member.user }, conversation),
      }),
    ),
  );
}

const assertCanPin = (actor, conversation) => {
  if (conversation.type === "group" && memberOf(conversation, actor._id).role !== "admin") {
    throw forbidden("ADMINS_ONLY", "Only admins can do this");
  }
};

export async function pinMessage(actor, conversation, messageId) {
  assertCanPin(actor, conversation);
  const { message } = await loadMessage(actor._id, messageId);
  if (!sameId(message.conversation, conversation._id)) throw notFound("Message not found");
  assertActive(message);
  const pinned = await Conversation.updateOne(
    { _id: conversation._id, [`pinnedMessages.${MAX_PINS - 1}`]: { $exists: false } },
    { $addToSet: { pinnedMessages: message._id } },
  );
  if (!pinned.matchedCount) throw badRequest("TOO_MANY_PINS", "Unpin something first");
  await announcePins(conversation._id);
}

async function unpin(conversation, messageId) {
  await Conversation.updateOne({ _id: conversation._id }, { $pull: { pinnedMessages: messageId } });
  await announcePins(conversation._id);
}

export async function unpinMessage(actor, conversation, messageId) {
  assertCanPin(actor, conversation);
  await unpin(conversation, toId(messageId));
}

/** True when some message this person can see carries the file. */
export async function canSeeFile(viewer, fileId) {
  const messages = await Message.find({ "attachments.file": fileId }).select("conversation createdAt deletedFor").lean();
  if (!messages.length) return false;
  const conversations = await Conversation.find({
    _id: { $in: messages.map((message) => message.conversation) },
    "members.user": viewer._id,
  }).lean();
  return messages.some((message) => {
    const conversation = conversations.find((c) => sameId(c._id, message.conversation));
    return conversation && audience(conversation, message).includes(String(viewer._id));
  });
}
