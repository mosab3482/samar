import { randomBytes } from "node:crypto";
import { env } from "../config/env.js";
import Conversation from "../models/Conversation.js";
import Friendship from "../models/Friendship.js";
import Message from "../models/Message.js";
import Status from "../models/Status.js";
import User from "../models/User.js";
import { emitTo } from "../realtime/hub.js";
import { HttpError } from "../utils/errors.js";
import generateUniqueCode from "../utils/generateUniqueCode.js";
import { loadConversation } from "./conversationAccess.js";
import { markRead, memberIds } from "./conversations.js";
import { CAST, minutesAgo, tellStory } from "./demoStory.js";
import { deleteFilesOf } from "./files.js";
import { sendMessage } from "./messages.js";
import { isBot } from "./relationships.js";
import { viewStatus } from "./statuses.js";

const LIFETIME_MS = 24 * 60 * 60 * 1000;
const MAX_SANDBOXES = 200;
const GUEST = { ar: "زائر", en: "Guest" };

const REPLIES = {
  omar: ["وصلتني. أكتب لك من الطريق", "أوافقك تماماً", "تمام، أشوفك على السطح", "صوّرها وأرسلها لي"],
  nour: ["حجزت لك مكاناً قرب الفانوس", "الموقد اشتغل أخيراً", "لا تنسوا الكراسي"],
  maya: ["Got it! I'll say that in Arabic next time 😄", "Ha, same here", "أشوفك الليلة! (I've been practising)"],
  sami: ["شكراً للقبول! متأخر كالعادة", "أنا على الباب"],
};

/** A private copy of the sample conversations for one visitor. Its people cannot meet anyone outside it. */
export async function createSandbox(lang) {
  if ((await User.countDocuments({ "demo.role": "layla" })) >= MAX_SANDBOXES) {
    throw new HttpError(503, "DEMO_BUSY", "Too many people are trying the demo right now");
  }
  const sandbox = randomBytes(5).toString("hex");
  const expiresAt = new Date(Date.now() + LIFETIME_MS);
  const people = {};
  for (const [role, person] of Object.entries(CAST)) {
    const isGuest = role === "layla";
    people[role] = await User.create({
      ...person,
      ...(isGuest && { fullName: GUEST[lang], bio: "" }),
      username: `${isGuest ? "guest" : role}_${sandbox}`,
      email: `${role}.${sandbox}@demo.invalid`,
      password: "!", // not a hash, so nobody can sign in with a password
      connectCode: await generateUniqueCode(),
      lastSeenAt: minutesAgo(3),
      demo: { sandbox, role, expiresAt },
    });
  }
  await tellStory(people);
  return people.layla;
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms).unref());
const answering = new Set();

/** One of the sample friends reads the message, types for a moment and answers. */
export async function answer(guest, conversation) {
  const id = String(conversation._id);
  if (!guest.demo || answering.has(id)) return;
  answering.add(id);
  try {
    const people = await User.find({ _id: { $in: memberIds(conversation), $ne: guest._id }, "demo.sandbox": guest.demo.sandbox });
    const friends = people.filter(isBot);
    if (!friends.length) return;
    const said = await Message.countDocuments({ conversation: conversation._id, sender: guest._id });
    const friend = friends[said % friends.length];
    const lines = REPLIES[friend.demo.role];

    await pause(env.demoPaceMs);
    for (const reader of friends) await markRead(reader, conversation);
    await pause(env.demoPaceMs);
    emitTo(String(guest._id), "typing", { conversationId: id, userId: String(friend._id), typing: true });
    await pause(env.demoPaceMs * 2);
    await sendMessage(friend, await loadConversation(friend._id, id), { content: lines[said % lines.length] });
  } catch (error) {
    // The guest may have blocked the friend or left the group in the meantime.
    if (!(error instanceof HttpError)) console.error("Demo reply failed", error);
  } finally {
    answering.delete(id);
  }
}

/** The sample friends look at a new status, one after the other. */
export async function watchStatus(guest, statusId) {
  if (!guest.demo) return;
  try {
    const friends = await User.find({ "demo.sandbox": guest.demo.sandbox, "demo.role": { $in: ["omar", "maya", "nour"] } });
    for (const friend of friends) {
      await pause(env.demoPaceMs * 3);
      await viewStatus(friend, statusId);
    }
  } catch (error) {
    if (!(error instanceof HttpError)) console.error("Demo view failed", error);
  }
}

/** A sample friend cannot talk, so they let it ring for a moment, decline and say why. */
export async function excuse(friend, guest, conversation, decline) {
  try {
    await pause(env.demoPaceMs * 5);
    await decline();
    await pause(env.demoPaceMs);
    const content =
      friend.demo.role === "maya"
        ? "I'm only a sample friend, so I can't pick up. Calls work between two real accounts 🙂"
        : "أنا صديق تجريبي فلا أستطيع الرد. المكالمات تعمل بين حسابين حقيقيين 🙂";
    await sendMessage(friend, await loadConversation(friend._id, String(conversation._id)), { content });
  } catch (error) {
    if (!(error instanceof HttpError)) console.error("Demo call failed", error);
  }
}

/** Erases demos that have run out, with everything that was written or uploaded in them. */
export async function removeExpiredSandboxes(now = new Date()) {
  const people = await User.find({ "demo.expiresAt": { $lte: now } }).select("_id").lean();
  if (!people.length) return 0;
  const ids = people.map((person) => person._id);
  const conversations = await Conversation.find({ "members.user": { $in: ids } }).distinct("_id");
  // Conversations go first: a message that arrives at this moment then finds none and removes itself.
  await Conversation.deleteMany({ _id: { $in: conversations } });
  await Message.deleteMany({ $or: [{ conversation: { $in: conversations } }, { sender: { $in: ids } }] });
  await Friendship.deleteMany({ $or: [{ requester: { $in: ids } }, { recipient: { $in: ids } }] });
  await Status.deleteMany({ owner: { $in: ids } });
  await deleteFilesOf(ids);
  await User.deleteMany({ _id: { $in: ids } });
  return ids.length;
}
