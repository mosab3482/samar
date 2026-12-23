import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { HttpError } from "../utils/errors.js";

const MINUTE = 60_000;
const byIp = (req) => ipKeyGenerator(req.ip);
const byUser = (req) => String(req.user._id);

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
    return { api: open, register: open, demo: open, login: open, findPerson: open, send: open, account: open };
  }
  return {
    api: limiter(MINUTE, 600, byIp),
    register: limiter(60 * MINUTE, 20, byIp),
    demo: limiter(60 * MINUTE, 6, byIp),
    login: limiter(
      15 * MINUTE,
      10,
      // Read the way sign-in reads it, or a space before the name would start a fresh count.
      (req) => `${byIp(req)}|${String(req.body?.identifier ?? "").trim().toLowerCase().slice(0, 100)}`,
      { skipSuccessfulRequests: true },
    ),
    // There are only a million Connect IDs, so walking through them has to be slow.
    findPerson: limiter(60 * MINUTE, 40, byUser),
    send: limiter(10_000, 40, byUser),
    account: limiter(15 * MINUTE, 20, byUser),
  };
}
