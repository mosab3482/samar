import { resolveSession } from "../services/session.js";

export default async function requireAuth(req, res, next) {
  const session = req.cookies?.jwt ? await resolveSession(req.cookies.jwt) : null;
  if (!session) return res.status(401).json({ code: "UNAUTHORIZED", message: "Please sign in" });
  req.user = session.user;
  req.sessionExpiresAt = session.expiresAt;
  next();
}
