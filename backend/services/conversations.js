import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import User from "../models/User.js";
import { emitTo } from "../realtime/hub.js";
import { badRequest, forbidden } from "../utils/errors.js";
import { pairKey, sameId, toId } from "../utils/ids.js";
import { directBlocker, loadGroup } from "./conversationAccess.js";
import { postSystemMessage } from "./messages.js";
import { PERSON_FIELDS, friendIds, presenceFor, shareReadMarks } from "./relationships.js";
import { MESSAGE_POPULATE, memberOf, publicUser, serializeMessage } from "./serialize.js";

export const MAX_MEMBERS = 100;
const UNREAD_CAP = 100;
/** A call that was answered or declined is no news to the person who did it. */
const NOTEWORTHY = { "call.outcome": { $nin: ["answered", "declined"] } };

export const memberIds = (conversation) => conversation.members.map((member) => String(member.user));

/**
 * The last message and the unread count of every conversation, in one query for the whole list instead of
 * two for each chat. The rules match visibleMessages().
 */
async function summarize(conversations, userId) {
  const messagesOf = (after, stages) => ({
    from: Message.collection.name,
    localField: "_id",
    foreignField: "conversation",
    let: { joinedAt: { $ifNull: ["$me.joinedAt", new Date(0)] }, readAt: { $ifNull: ["$me.readAt", new Date(0)] } },
    pipeline: [
      { $match: { deletedFor: { $ne: userId }, $expr: { $and: [{ $gte: ["$createdAt", "$$joinedAt"] }, ...after] } } },
      ...stages,
    ],
  });
  const rows = await Conversation.aggregate([
    { $match: { _id: { $in: conversations.map((conversation) => conversation._id) } } },
    { $project: { me: { $first: { $filter: { input: "$members", cond: { $eq: ["$$this.user", userId] } } } } } },
    { $lookup: { ...messagesOf([], [{ $sort: { createdAt: -1, _id: -1 } }, { $limit: 1 }]), as: "last" } },
    {
      $lookup: {
        ...messagesOf(
          [{ $gt: ["$createdAt", "$$readAt"] }],
          [
            { $match: { sender: { $ne: userId }, type: { $ne: "system" }, deletedAt: null, ...NOTEWORTHY } },
            { $limit: UNREAD_CAP },
            { $count: "n" },
          ],
        ),
        as: "unread",
      },
    },
  ]);
  const lean = (path) => ({ ...path, options: { lean: true } });
  await Message.populate(rows.flatMap((row) => row.last), MESSAGE_POPULATE.map(lean));
  return new Map(rows.map((row) => [String(row._id), { last: row.last[0] ?? null, unread: row.unread[0]?.n ?? 0 }]));
}

/** Conversations as one person sees them: their unread count, their settings, what they may know of others. */
export async function describe(viewer, conversations) {
  const userIds = [...new Set(conversations.flatMap(memberIds))];
  const [users, friends, summaries] = await Promise.all([
    User.find({ _id: { $in: userIds } }).select(PERSON_FIELDS).lean(),
    friendIds(viewer._id),
    summarize(conversations, viewer._id),
  ]);
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const presenceOf = await presenceFor(viewer, users);

  return conversations.map((conversation) => {
    const me = memberOf(conversation, viewer._id);
    const { last, unread } = summaries.get(String(conversation._id)) ?? { last: null, unread: 0 };
    const members = conversation.members.map((member) => {
      const user = byId.get(String(member.user));
      const mine = sameId(member.user, viewer._id);
      return {
        user: { ...publicUser(user), id: String(member.user) },
        role: member.role,
        readAt: mine || (user && shareReadMarks(viewer, user)) ? member.readAt : null,
      };
    });
    const view = {
      id: String(conversation._id),
      type: conversation.type,
      name: conversation.name ?? "",
      description: conversation.description ?? "",
      avatar: conversation.avatar ?? "",
      peer: null,
      members,
      canSend: true,
      sendBlocker: null,
      unread,
      muted: me.muted,
      archived: me.archived,
      pinned: me.pinned,
      lastMessage: last && serializeMessage(last),
      lastActivityAt: conversation.lastActivityAt,
    };
    if (conversation.type === "direct") {
      const peerId = memberIds(conversation).find((id) => !sameId(id, viewer._id));
      const peer = byId.get(peerId);
      view.peer = { ...publicUser(peer), id: peerId, ...(peer ? presenceOf(peer) : { online: false, lastSeenAt: null }) };
      view.sendBlocker = directBlocker(viewer, peer, friends.includes(peerId));
      view.canSend = !view.sendBlocker;
    }
    return view;
  });
}

export async function listConversations(viewer) {
  const conversations = await Conversation.find({ "members.user": viewer._id }).sort({ lastActivityAt: -1 }).lean();
  return describe(viewer, conversations);
}

export const describeOne = async (viewer, conversation) => (await describe(viewer, [conversation]))[0];

/** Sends every member their own view of the conversation. */
export async function broadcast(conversationId) {
  const conversation = await Conversation.findById(conversationId).lean();
  if (!conversation) return;
  const users = await User.find({ _id: { $in: memberIds(conversation) } }).lean();
  await Promise.all(
    users.map(async (user) =>
      emitTo(String(user._id), "conversation:upsert", { conversation: await describeOne(user, conversation) }),
    ),
  );
}

export async function openDirect(a, b) {
  const directKey = pairKey(a, b);
  try {
    return await Conversation.findOneAndUpdate(
      { directKey },
      { $setOnInsert: { type: "direct", members: [{ user: a }, { user: b }], lastActivityAt: new Date() } },
      { upsert: true, returnDocument: "after", lean: true },
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    return Conversation.findOne({ directKey }).lean();
  }
}

/** Checks that everyone in the list is a friend of the person adding them. */
async function friendsOnly(actor, ids) {
  const wanted = [...new Set(ids)].filter((id) => !sameId(id, actor._id));
  const friends = await friendIds(actor._id);
  if (wanted.some((id) => !friends.includes(id))) throw forbidden("NOT_FRIENDS", "You can only add your friends");
  return User.find({ _id: { $in: wanted } }).select("fullName").lean();
}

export async function createGroup(actor, { name, description, memberIds: ids }) {
  const people = await friendsOnly(actor, ids);
  if (!people.length) throw badRequest("NO_MEMBERS", "Add at least one friend");
  const conversation = await Conversation.create({
    type: "group",
    name,
    description,
    members: [{ user: actor._id, role: "admin" }, ...people.map((person) => ({ user: person._id }))],
  });
  await postSystemMessage(conversation, actor, { event: "created", value: name });
  await broadcast(conversation._id);
  return Conversation.findById(conversation._id).lean();
}

export async function updateGroup(actor, conversationId, changes) {
  const group = await loadGroup(actor._id, conversationId, { admin: true });
  await Conversation.updateOne({ _id: group._id }, { $set: changes });
  if (changes.name && changes.name !== group.name) {
    await postSystemMessage(group, actor, { event: "renamed", value: changes.name });
  }
  await broadcast(group._id);
  return group;
}

export async function addMembers(actor, conversationId, ids) {
  const group = await loadGroup(actor._id, conversationId, { admin: true });
  const people = (await friendsOnly(actor, ids)).filter((person) => !memberOf(group, person._id));
  if (group.members.length + people.length > MAX_MEMBERS) throw badRequest("GROUP_FULL", "This group is full");
  const joinedAt = new Date();
  for (const person of people) {
    await Conversation.updateOne(
      { _id: group._id, "members.user": { $ne: person._id } },
      { $push: { members: { user: person._id, role: "member", joinedAt } } },
    );
  }
  if (people.length) {
    const fresh = await Conversation.findById(group._id).lean();
    await postSystemMessage(fresh, actor, { event: "added", targets: people.map((p) => p.fullName) });
    await broadcast(group._id);
  }
}

export async function removeMember(actor, conversationId, userId) {
  const group = await loadGroup(actor._id, conversationId, { admin: true });
  const target = toId(userId);
  if (sameId(target, actor._id)) throw badRequest("USE_LEAVE", "Leave the group instead");
  if (!memberOf(group, target)) return;
  await Conversation.updateOne({ _id: group._id }, { $pull: { members: { user: target } } });
  const person = await User.findById(target).select("fullName").lean();
  await afterDeparture(group, target, actor, { event: "removed", targets: [person?.fullName ?? ""] });
}

export async function leaveGroup(actor, conversationId) {
  const group = await loadGroup(actor._id, conversationId);
  await Conversation.updateOne({ _id: group._id }, { $pull: { members: { user: actor._id } } });
  await afterDeparture(group, actor._id, actor, { event: "left" });
}

async function afterDeparture(group, goneId, actor, system) {
  emitTo(String(goneId), "conversation:removed", { conversationId: String(group._id) });
  const fresh = await Conversation.findById(group._id).lean();
  if (!fresh.members.length) return;
  if (!fresh.members.some((member) => member.role === "admin")) {
    // Whoever has been here longest takes over.
    await Conversation.updateOne(
      { _id: group._id, "members.user": fresh.members[0].user },
      { $set: { "members.$.role": "admin" } },
    );
  }
  await postSystemMessage(fresh, actor, system);
  await broadcast(group._id);
}

export async function setRole(actor, conversationId, userId, role) {
  const group = await loadGroup(actor._id, conversationId, { admin: true });
  const target = toId(userId);
  const admins = group.members.filter((member) => member.role === "admin");
  if (role === "member" && admins.length === 1 && sameId(admins[0].user, target)) {
    throw badRequest("LAST_ADMIN", "A group needs at least one admin");
  }
  await Conversation.updateOne({ _id: group._id, "members.user": target }, { $set: { "members.$.role": role } });
  await broadcast(group._id);
}

export async function updateSettings(viewer, conversation, settings) {
  const changes = Object.fromEntries(Object.entries(settings).map(([key, value]) => [`members.$.${key}`, value]));
  await Conversation.updateOne({ _id: conversation._id, "members.user": viewer._id }, { $set: changes });
  emitTo(String(viewer._id), "sync", { topics: ["conversations"] });
}

export async function markRead(viewer, conversation) {
  const readAt = new Date();
  await Conversation.updateOne(
    { _id: conversation._id, "members.user": viewer._id },
    { $set: { "members.$.readAt": readAt } },
  );
  const others = await User.find({ _id: { $in: memberIds(conversation), $ne: viewer._id } }).select("privacy").lean();
  const audience = others.filter((user) => shareReadMarks(viewer, user)).map((user) => String(user._id));
  emitTo([String(viewer._id), ...audience], "conversation:read", {
    conversationId: String(conversation._id),
    userId: String(viewer._id),
    readAt,
  });
}
