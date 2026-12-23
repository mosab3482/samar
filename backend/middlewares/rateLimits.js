import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { HttpError } from "../utils/errors.js";

const MINUTE = 60_000;
const byIp = (req) => ipKeyGenerator(req.ip);
const byUser = (req) => String(req.user._id);
// Read the way sign-in reads it, or a space before the name would start a fresh count.
const byAccount = (req) => String(req.body?.identifier ?? "").trim().toLowerCase().slice(0, 100);

const limiter = (windowMs, limit, keyGenerator, options = {}) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (req, res, next) => next(new HttpError(429, "RATE_LIMITED", "Too many attempts. Try again later.")),
    ...options,
  });

export function createLimits(enabled) {
  if (!enabled) {
    const open = (req, res, next) => next();
    return { api: open, register: open, code: open, forgot: open, demo: open, login: open, findPerson: open, send: open, account: open };
  }
  return {
    api: limiter(MINUTE, 600, byIp),
    register: limiter(60 * MINUTE, 20, byIp),
    // Each code also has its own count of guesses, and each address its own count of mails.
    code: limiter(15 * MINUTE, 40, byIp),
    forgot: limiter(60 * MINUTE, 20, byIp),
    // An address can be made up by whoever reaches the server without going through the site's host, so
    // the two limits that matter most have a second, wider count that does not depend on it.
    demo: [limiter(60 * MINUTE, 6, byIp), limiter(60 * MINUTE, 200, () => "everyone")],
    login: [
      limiter(15 * MINUTE, 10, (req) => `${byIp(req)}|${byAccount(req)}`, { skipSuccessfulRequests: true }),
      limiter(15 * MINUTE, 50, byAccount, { skipSuccessfulRequests: true }),
    ],
    // There are only a million Connect IDs, so walking through them has to be slow.
    findPerson: limiter(60 * MINUTE, 40, byUser),
    send: limiter(10_000, 40, byUser),
    account: limiter(15 * MINUTE, 20, byUser),
  };
}
