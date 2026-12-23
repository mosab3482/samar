import Friendship from "../models/Friendship.js";
import User from "../models/User.js";
import { HttpError, forbidden } from "../utils/errors.js";
import { pairKey, sameId } from "../utils/ids.js";
import { areFriends, hasBlocked, sameWorld } from "./relationships.js";

const nobody = (byCode) =>
  byCode
    ? new HttpError(404, "CODE_NOT_FOUND", "Nobody has this Connect ID")
    : new HttpError(404, "USERNAME_NOT_FOUND", "Nobody can be found by this username");

/**
 * Finds someone by their whole username or their Connect ID. Being blocked, or having chosen not to be
 * found by username, looks the same as a name nobody has.
 */
export async function findPerson(viewer, { connectCode, username }) {
  const person = await User.findOne(
    connectCode ? { connectCode } : { username: { $in: [username, username.toLowerCase()] } },
  ).lean();
  if (!person || hasBlocked(person, viewer._id) || !sameWorld(viewer, person)) throw nobody(connectCode);
  if (!connectCode && person.privacy?.findable === false && !sameId(person._id, viewer._id)) throw nobody(connectCode);
  return person;
}

/** What two people are to each other, as the first of them sees it. */
export async function relationTo(viewer, person) {
  if (sameId(viewer._id, person._id)) return "self";
  if (hasBlocked(viewer, person._id)) return "blocked";
  const friendship = await Friendship.findOne({ pairKey: pairKey(viewer._id, person._id) }).lean();
  if (!friendship) return "none";
  if (friendship.status === "accepted") return "friend";
  return sameId(friendship.requester, viewer._id) ? "sent" : "received";
}

/** You may pass on yourself or a friend, and only someone who can be found by username anyway. */
export async function assertCanShare(sender, personId) {
  const person = sameId(personId, sender._id) ? sender : await User.findById(personId).select("privacy blocked").lean();
  const known = person && (person === sender || (await areFriends(sender._id, personId)));
  if (!known || hasBlocked(person, sender._id)) throw forbidden("NOT_FRIENDS", "You can only share your friends");
  if (person.privacy?.findable === false) {
    throw forbidden("CONTACT_PRIVATE", "This person chose not to be found by username");
  }
}
