import mongoose from "mongoose";
import Message from "../models/Message.js";
import { HttpError } from "../utils/errors.js";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 6;

const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: "files" });

const starts = (buffer, bytes, offset = 0) => bytes.every((byte, i) => buffer[offset + i] === byte);
const ascii = (buffer, from, to) => buffer.toString("latin1", from, to);

/** Reads the type from the bytes. The name and type sent by the browser are not trusted. */
export function detect(buffer, { voice = false } = {}) {
  if (starts(buffer, [0x89, 0x50, 0x4e, 0x47])) return { kind: "image", mime: "image/png" };
  if (starts(buffer, [0xff, 0xd8, 0xff])) return { kind: "image", mime: "image/jpeg" };
  if (/^GIF8[79]a/.test(ascii(buffer, 0, 6))) return { kind: "image", mime: "image/gif" };
  if (ascii(buffer, 0, 4) === "RIFF" && ascii(buffer, 8, 12) === "WEBP") return { kind: "image", mime: "image/webp" };
  if (voice) {
    if (starts(buffer, [0x1a, 0x45, 0xdf, 0xa3])) return { kind: "voice", mime: "audio/webm" };
    if (ascii(buffer, 0, 4) === "OggS") return { kind: "voice", mime: "audio/ogg" };
    if (ascii(buffer, 4, 8) === "ftyp") return { kind: "voice", mime: "audio/mp4" };
  }
  return { kind: "file", mime: "application/octet-stream" };
}

const cleanName = (name) =>
  // eslint-disable-next-line no-control-regex
  (name ?? "").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "").replace(/^.*[\\/]/, "").trim().slice(-120) || "file";

export async function saveFile(buffer, { name, mime, usage, owner }) {
  const upload = bucket().openUploadStream(cleanName(name), { metadata: { mime, usage, owner } });
  await new Promise((resolve, reject) => {
    upload.once("finish", resolve);
    upload.once("error", reject);
    upload.end(buffer);
  });
  return { id: upload.id, name: upload.filename };
}

/** Uploads are kept in the database, so each person has a limit. Visitors trying the demo get a small one. */
const quotaOf = (user) => (user.demo ? 20 : 500) * 1024 * 1024;

export async function assertRoomFor(user, uploads) {
  const incoming = uploads.reduce((sum, upload) => sum + upload.size, 0);
  if (!incoming) return;
  const [stored] = await mongoose.connection.db
    .collection("files.files")
    .aggregate([{ $match: { "metadata.owner": user._id } }, { $group: { _id: null, bytes: { $sum: "$length" } } }])
    .toArray();
  if ((stored?.bytes ?? 0) + incoming > quotaOf(user)) {
    throw new HttpError(413, "STORAGE_FULL", "You have used all your space for files");
  }
}

export async function deleteFilesOf(owners) {
  for await (const file of bucket().find({ "metadata.owner": { $in: owners } })) await deleteFile(file._id);
}

export const findFile = (id) => bucket().find({ _id: id }).next();

export const openFile = (id, range) =>
  bucket().openDownloadStream(id, range && { start: range.start, end: range.end + 1 });

export async function deleteFile(id) {
  await bucket().delete(id).catch(() => {}); // already gone is fine
}

/** Deletes files that no remaining message points to. Forwarded messages share the same file. */
export async function deleteUnusedFiles(ids) {
  for (const id of ids) {
    if (!(await Message.exists({ "attachments.file": id }))) await deleteFile(id);
  }
}

export const avatarUrl = (id) => `/api/files/${id}`;

export async function deleteAvatar(url) {
  const id = /^\/api\/files\/([a-f\d]{24})$/.exec(url ?? "")?.[1];
  if (id) await deleteFile(new mongoose.Types.ObjectId(id));
}
