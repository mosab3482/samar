import { env } from "../config/env.js";
import { forbidden } from "../utils/errors.js";

/** Browsers always send Origin on cross-site writes. Clients without one carry no cookie jar to abuse. */
export const originAllowed = (origin) => !origin || env.allowedOrigins.includes(origin);

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

export function originGuard(req, res, next) {
  if (SAFE.has(req.method) || originAllowed(req.headers.origin)) return next();
  next(forbidden("BAD_ORIGIN", "This request came from another site"));
}
