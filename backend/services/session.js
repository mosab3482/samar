import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import User from "../models/User.js";

const WEEK_SECONDS = 7 * 24 * 60 * 60;

const cookieOptions = () => ({
  httpOnly: true,
  path: "/",
  sameSite: env.crossSiteCookie ? "none" : "lax",
  secure: env.crossSiteCookie || env.isProduction,
});

export function startSession(res, user) {
  const token = jwt.sign({ userId: String(user._id), v: user.tokenVersion ?? 0 }, env.jwtSecret, {
    expiresIn: WEEK_SECONDS,
  });
  res.cookie("jwt", token, { ...cookieOptions(), maxAge: WEEK_SECONDS * 1000 });
}

export function endSession(res) {
  res.clearCookie("jwt", cookieOptions());
}

/** The signed-in user and when the session ends, or null for any token that should not be trusted. */
export async function resolveSession(token) {
  let claims;
  try {
    claims = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
  } catch {
    return null;
  }
  const user = await User.findById(claims.userId).select("-password");
  if (!user || (user.tokenVersion ?? 0) !== (claims.v ?? 0)) return null;
  return { user, expiresAt: claims.exp ? claims.exp * 1000 : null };
}
