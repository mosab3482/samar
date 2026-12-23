import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import EmailCode from "../models/EmailCode.js";
import { HttpError, badRequest } from "../utils/errors.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const CODE_MINUTES = 10;
const GUESSES = 5;
/** How many codes one address or username can be sent. Kept in the database, so a restart does not clear it. */
const PER_HOUR = 5;
const PER_DAY = 10;
/** For everyone together, so that nobody can use up the mails the site may send, or send them to strangers in bulk. */
const ALL_PER_HOUR = 100;

export const codeExpired = () => badRequest("CODE_EXPIRED", "This code no longer works. Ask for a new one.");

const hashOf = (id, code) => createHmac("sha256", env.jwtSecret).update(`email-code:${id}:${code}`).digest();

/** Makes a code. Only its hash is stored, so this is the one moment when it can be sent. */
export async function createCode({ purpose, key, signup, user }) {
  const id = randomBytes(24).toString("base64url");
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await EmailCode.create({
    _id: id,
    purpose,
    key,
    signup,
    user,
    codeHash: hashOf(id, code).toString("base64url"),
    expiresAt: new Date(Date.now() + CODE_MINUTES * MINUTE),
  });
  // Counted after saving. The other way round, requests sent together would all see room for one more.
  const since = (ms, filter) => EmailCode.countDocuments({ ...filter, createdAt: { $gte: new Date(Date.now() - ms) } });
  const [hour, day, all] = await Promise.all([since(HOUR, { purpose, key }), since(24 * HOUR, { purpose, key }), since(HOUR)]);
  if (hour > PER_HOUR || day > PER_DAY || all > ALL_PER_HOUR) {
    await forgetCode(id);
    throw new HttpError(429, "RATE_LIMITED", "Too many codes. Try again later.");
  }
  return { id, code };
}

export const forgetCode = (id) => EmailCode.deleteOne({ _id: id });

/** The sign-up that is waiting for a code, or null. */
export const waitingSignup = async (id) =>
  (await EmailCode.findOne({ _id: id, purpose: "signup", usedAt: null }).lean())?.signup ?? null;

/** Accepts the right code once and returns what it was for. */
export async function redeemCode(purpose, id, code) {
  const found = await EmailCode.findOneAndUpdate(
    { _id: id, purpose, usedAt: null, expiresAt: { $gt: new Date() }, attempts: { $lt: GUESSES } },
    { $inc: { attempts: 1 } }, // before comparing, so guesses sent together count too
  ).lean();
  if (!found) throw codeExpired();
  if (!timingSafeEqual(Buffer.from(found.codeHash, "base64url"), hashOf(id, code))) {
    throw badRequest("CODE_WRONG", "This code is not right");
  }
  if (!(await retire({ _id: id })).modifiedCount) throw codeExpired();
  return found;
}

/** Ends codes that were not used yet, and drops the details they carried. */
export const retire = (filter) =>
  EmailCode.updateMany({ ...filter, usedAt: null }, { $set: { usedAt: new Date() }, $unset: { signup: 1 } });
