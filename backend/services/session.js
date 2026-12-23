import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import User from "../models/User.js";

const WEEK_SECONDS = 7 * 24 * 60 * 60;
const TICKET = "socket";
const TICKET_SECONDS = 60;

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
  const claims = read(token);
  // A ticket is signed with the same secret, but it only opens a live connection.
  if (!claims || claims.aud) return null;
  return withUser(claims, claims.exp);
}

/**
 * Stands in for the cookie when live events connect to another domain, where browsers may not send it.
 * The page asks for a ticket through its own domain and hands it over at once.
 */
export const socketTicket = (user, sessionExpiresAt) =>
  jwt.sign(
    { userId: String(user._id), v: user.tokenVersion ?? 0, sessionEnds: Math.floor(sessionExpiresAt / 1000) },
    env.jwtSecret,
    { audience: TICKET, expiresIn: TICKET_SECONDS },
  );

export async function resolveTicket(ticket) {
  const claims = read(ticket, { audience: TICKET });
  return claims && withUser(claims, claims.sessionEnds);
}

function read(token, options) {
  try {
    return jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"], ...options });
  } catch {
    return null;
  }
}

async function withUser(claims, endsAt) {
  const user = await User.findById(claims.userId).select("-password");
  if (!user || (user.tokenVersion ?? 0) !== (claims.v ?? 0)) return null;
  return { user, expiresAt: endsAt ? endsAt * 1000 : null };
}
