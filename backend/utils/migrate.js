import mongoose from "mongoose";
import Conversation from "../models/Conversation.js";
import Friendship from "../models/Friendship.js";
import Message from "../models/Message.js";
import { pairKey } from "./ids.js";

const LEGACY_INDEX = "participants.0_1_participants.1_1";
const LEGACY = {
  friendships: { status: { $exists: false } },
  conversations: { members: { $exists: false }, participants: { $exists: true } },
};

/** Brings a YoyaChat database up to date. Safe to run on every start: finished records are skipped. */
export async function runMigrations() {
  await keepOriginals();
  await dropLegacyIndex();
  await migrateFriendships();
  await migrateConversations();
  // Finding how much one person has uploaded should not read every file.
  await mongoose.connection.db.collection("files.files").createIndex({ "metadata.owner": 1 });
}

/** Copies the records that are about to change, once, so the old version can be brought back. */
async function keepOriginals() {
  const { db } = mongoose.connection;
  for (const [name, legacy] of Object.entries(LEGACY)) {
    const copy = `yoyachat_${name}`;
    if (await db.collection(copy).findOne()) continue;
    if (!(await db.collection(name).findOne(legacy))) continue;
    await db.collection(name).aggregate([{ $match: legacy }, { $out: copy }]).toArray();
    console.log(`Kept the original ${name} in ${copy}`);
  }
}

/** The old index allowed a single conversation per first two people, which rules out groups. */
async function dropLegacyIndex() {
  const collection = mongoose.connection.db.collection("conversations");
  const indexes = await collection.indexes().catch(() => []);
  if (indexes.some((index) => index.name === LEGACY_INDEX)) await collection.dropIndex(LEGACY_INDEX);
}

/** Friendships made before requests existed were mutual at once, so they count as accepted. */
async function migrateFriendships() {
  const friendships = Friendship.collection;
  for await (const doc of friendships.find(LEGACY.friendships)) {
    const update = { status: "accepted", pairKey: pairKey(doc.requester, doc.recipient) };
    try {
      await friendships.updateOne({ _id: doc._id }, { $set: update });
    } catch (error) {
      if (error.code !== 11000) throw error;
      // The same pair was stored in both directions. One record holds the key; the other stays as it was.
      await friendships.updateOne({ _id: doc._id }, { $set: { status: "accepted" } });
    }
  }
}

async function migrateConversations() {
  const conversations = Conversation.collection;
  for await (const doc of conversations.find(LEGACY.conversations)) {
    const members = [];
    for (const user of doc.participants) {
      const readAt = await legacyReadAt(doc, user);
      members.push({ user, role: "member", joinedAt: null, readAt, muted: false, archived: false, pinned: false });
    }
    const last = await Message.findOne({ conversation: doc._id }).sort({ createdAt: -1 }).select("createdAt").lean();
    await conversations.updateOne(
      { _id: doc._id },
      {
        $set: {
          type: "direct",
          members,
          directKey: pairKey(...doc.participants),
          lastActivityAt: last?.createdAt ?? doc.updatedAt ?? new Date(),
        },
      },
    );
  }
}

/** Unread used to be a counter. The same number of messages must be newer than the new read time. */
async function legacyReadAt(doc, user) {
  const unread = doc.unreadCounts?.[String(user)] ?? 0;
  if (unread <= 0) return new Date();
  const firstUnread = await Message.find({ conversation: doc._id, sender: { $ne: user } })
    .sort({ createdAt: -1 })
    .skip(unread - 1)
    .limit(1)
    .select("createdAt")
    .lean();
  return firstUnread.length
    ? new Date(firstUnread[0].createdAt.getTime() - 1)
    : null;
}
