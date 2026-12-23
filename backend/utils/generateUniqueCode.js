import { randomInt } from "node:crypto";
import User from "../models/User.js";

/** A 6-digit Connect ID that nobody uses. */
export default async function generateUniqueCode() {
  let code;
  do {
    code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  } while (await User.exists({ connectCode: code }));
  return code;
}
