import Conversation from "../models/Conversation.js";
import Status from "../models/Status.js";
import User from "../models/User.js";
import { emitTo } from "../realtime/hub.js";
import { HttpError, badRequest, notFound } from "../utils/errors.js";
import { pairKey, sameId, toId } from "../utils/ids.js";
import { assertRoomFor, deleteFile, detect, saveFile } from "./files.js";
import { sendMessage } from "./messages.js";
import { PERSON_FIELDS, friendIds, hasBlocked, shareReadMarks } from "./relationships.js";
import { publicUser } from "./serialize.js";

export const STATUS_LIFETIME_MS = 24 * 60 * 60 * 1000;
const MAX_ACTIVE = 30;
const FIELDS = `${PERSON_FIELDS} statusHiddenFrom`;

const active = () => ({ expiresAt: { $gt: new Date() } });

/** Whether a friend may see what this person posts. */
const showsTo = (owner, friend) =>
  !hasBlocked(owner, friend._id) &&
  !hasBlocked(friend, owner._id) &&
  !(owner.statusHiddenFrom ?? []).some((id) => sameId(id, friend._id));

const friendsOf = async (user) => User.find({ _id: { $in: await friendIds(user._id) } }).select(FIELDS).lean();

async function announce(owner) {
  const audience = (await friendsOf(owner)).filter((friend) => showsTo(owner, friend));
  emitTo([owner, ...audience].map((user) => String(user._id)), "sync", { topics: ["statuses"] });
}

const present = (status) => ({
  id: String(status._id),
  kind: status.kind,
  text: status.text ?? "",
  style: status.style,
  image: status.file ? { id: String(status.file), width: status.width, height: status.height } : null,
  createdAt: status.createdAt,
  expiresAt: status.expiresAt,
});

/** Who has seen a status, as far as its owner may know: read marks have to be on for both. */
async function viewersOf(owner, statuses) {
  const ids = [...new Set(statuses.flatMap((status) => status.viewers.map((viewer) => String(viewer.user))))];
  const people = await User.find({ _id: { $in: ids } }).select(PERSON_FIELDS).lean();
  const known = new Map(people.filter((person) => shareReadMarks(owner, person)).map((person) => [String(person._id), person]));
  return (status) =>
    status.viewers.flatMap(({ user, at }) => (known.has(String(user)) ? [{ user: publicUser(known.get(String(user))), at }] : []));
}

export async function listStatuses(viewer) {
  const friends = (await friendsOf(viewer)).filter((friend) => showsTo(friend, viewer));
  const found = await Status.find({ owner: { $in: [viewer._id, ...friends.map((friend) => friend._id)] }, ...active() })
    .sort({ createdAt: 1 })
    .lean();
  const mine = found.filter((status) => sameId(status.owner, viewer._id));
  const viewers = await viewersOf(viewer, mine);
  const byOwner = Map.groupBy(found, (status) => String(status.owner));
  return {
    mine: mine.map((status) => ({ ...present(status), views: viewers(status).length })),
    friends: friends
      .filter((friend) => byOwner.has(String(friend._id)))
      .map((friend) => ({
        user: publicUser(friend),
        items: byOwner.get(String(friend._id)).map((status) => ({
          ...present(status),
          seen: status.viewers.some((seen) => sameId(seen.user, viewer._id)),
        })),
      })),
  };
}

export async function postStatus(owner, { text, style, width, height }, upload) {
  if (!text && !upload) throw badRequest("EMPTY_MESSAGE", "Write something first");
  if ((await Status.countDocuments({ owner: owner._id, ...active() })) >= MAX_ACTIVE) {
    throw badRequest("TOO_MANY_STATUSES", "Delete a status first");
  }
  const fields = { owner: owner._id, kind: "text", text, style, expiresAt: new Date(Date.now() + STATUS_LIFETIME_MS) };
  if (upload) {
    const { kind, mime } = detect(upload.buffer);
    if (kind !== "image") throw badRequest("NOT_AN_IMAGE", "Choose a picture");
    await assertRoomFor(owner, [upload]);
    const { id } = await saveFile(upload.buffer, { name: "status", mime, usage: "status", owner: owner._id });
    Object.assign(fields, { kind, file: id, width, height });
  }
  const status = await Status.create(fields);
  await announce(owner);
  return { ...present(status), views: 0 };
}

const loadOwn = async (owner, id) => {
  const status = await Status.findOne({ _id: toId(id), owner: owner._id, ...active() }).lean();
  if (!status) throw notFound("Status not found");
  return status;
};

/** The only way to reach someone else's status. Not being shown it means it does not exist. */
async function loadShown(viewer, filter) {
  const status = await Status.findOne({ ...filter, ...active() }).lean();
  if (!status) throw notFound("Status not found");
  if (sameId(status.owner, viewer._id)) return { status, owner: viewer };
  const owner = await User.findById(status.owner).select(FIELDS).lean();
  const friends = owner && (await friendIds(viewer._id)).includes(String(owner._id));
  if (!friends || !showsTo(owner, viewer)) throw notFound("Status not found");
  return { status, owner };
}

export async function viewStatus(viewer, id) {
  const { status, owner } = await loadShown(viewer, { _id: toId(id) });
  if (owner === viewer) return;
  const seen = await Status.updateOne(
    { _id: status._id, "viewers.user": { $ne: viewer._id } },
    { $push: { viewers: { user: viewer._id, at: new Date() } } },
  );
  if (!seen.modifiedCount) return;
  const told = shareReadMarks(owner, viewer) ? [owner, viewer] : [viewer];
  emitTo(told.map((user) => String(user._id)), "sync", { topics: ["statuses"] });
}

export async function listViewers(owner, id) {
  const status = await loadOwn(owner, id);
  return (await viewersOf(owner, [status]))(status).reverse();
}

/** An answer goes to the chat between the two, with a note of what it was about. */
export async function replyToStatus(viewer, id, content) {
  const { status, owner } = await loadShown(viewer, { _id: toId(id) });
  if (owner === viewer) throw badRequest("SELF", "This is your own status");
  const conversation = await Conversation.findOne({ directKey: pairKey(viewer._id, owner._id) }).lean();
  if (!conversation) throw new HttpError(404, "NOT_FOUND", "Conversation not found");
  const message = await sendMessage(viewer, conversation, { content, status: { kind: status.kind, text: status.text.slice(0, 160) } });
  return { message, conversation };
}

async function erase(statuses) {
  for (const status of statuses) if (status.file) await deleteFile(status.file);
  await Status.deleteMany({ _id: { $in: statuses.map((status) => status._id) } });
}

export async function deleteStatus(owner, id) {
  await erase([await loadOwn(owner, id)]);
  await announce(owner);
}

export async function removeExpiredStatuses(now = new Date()) {
  const expired = await Status.find({ expiresAt: { $lte: now } }).select("file").lean();
  await erase(expired);
  return expired.length;
}

export const canSeeStatusFile = (viewer, file) =>
  loadShown(viewer, { file }).then(
    () => true,
    (error) => {
      if (error instanceof HttpError) return false;
      throw error;
    },
  );
