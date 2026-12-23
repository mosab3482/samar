import { badRequest } from "../utils/errors.js";
import { assertRoomFor, avatarUrl, detect, saveFile } from "./files.js";

/** Stores an uploaded profile or group picture and returns its address. */
export async function storeAvatar(file, user) {
  if (!file || detect(file.buffer).kind !== "image") throw badRequest("NOT_AN_IMAGE", "Choose a picture");
  await assertRoomFor(user, [file]);
  const { mime } = detect(file.buffer);
  const { id } = await saveFile(file.buffer, { name: "avatar", mime, usage: "avatar", owner: user._id });
  return avatarUrl(id);
}
