import Friendship from "../models/Friendship.js";
import User from "../models/User.js";
import { pairKey, sameId } from "../utils/ids.js";
import { presence } from "./presence.js";

/** What is loaded about other people to decide what the viewer may see of them. */
export const PERSON_FIELDS = "fullName username avatar bio privacy blocked lastSeenAt demo";

export async function friendIds(userId) {
  const friendships = await Friendship.find({
    status: "accepted",
    $or: [{ requester: userId }, { recipient: userId }],
  })
    .select("requester recipient")
    .lean();
  return [...new Set(friendships.map((f) => String(sameId(f.requester, userId) ? f.recipient : f.requester)))];
}

export const areFriends = async (a, b) =>
  Boolean(await Friendship.exists({ pairKey: pairKey(a, b), status: "accepted" }));

export const hasBlocked = (user, otherId) => (user.blocked ?? []).some((id) => sameId(id, otherId));

/** The sample friends inside a demo, who answer by themselves. Every demo role but the visitor's own. */
export const isBot = (user) => Boolean(user.demo) && user.demo.role !== "layla";

/** Real people and demo people never meet, and neither do two demos. */
export const sameWorld = (a, b) => (a.demo?.sandbox ?? null) === (b.demo?.sandbox ?? null);

/** Presence is mutual: whoever hides theirs cannot see anyone else's. */
export const sharePresence = (a, b) =>
  a.privacy?.presence !== false && b.privacy?.presence !== false && !hasBlocked(a, b._id) && !hasBlocked(b, a._id);

export const shareReadMarks = (a, b) =>
  a.privacy?.readReceipts !== false && b.privacy?.readReceipts !== false;

export async function presenceFor(viewer, users) {
  const online = await presence.online(users.map((user) => String(user._id)));
  return (user) =>
    sharePresence(viewer, user)
      ? { online: online.has(String(user._id)) || isBot(user), lastSeenAt: user.lastSeenAt ?? null }
      : { online: false, lastSeenAt: null };
}

/** The friends who are allowed to know when this person comes and goes. */
export async function presenceAudience(user) {
  const friends = await User.find({ _id: { $in: await friendIds(user._id) } }).select("privacy blocked").lean();
  return friends.filter((friend) => sharePresence(user, friend)).map((friend) => String(friend._id));
}
