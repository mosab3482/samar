import bcrypt from "bcryptjs";
import { Router } from "express";
import { env } from "../config/env.js";
import requireAuth from "../middlewares/auth.js";
import User from "../models/User.js";
import { disconnectUser } from "../realtime/hub.js";
import { createSandbox } from "../services/demo.js";
import { ownUser } from "../services/serialize.js";
import { endSession, socketTicket, startSession } from "../services/session.js";
import { HttpError, badRequest, notFound } from "../utils/errors.js";
import generateUniqueCode from "../utils/generateUniqueCode.js";
import { demoSchema, loginSchema, passwordSchema, registerSchema } from "../utils/schemas.js";

const ROUNDS = process.env.NODE_ENV === "test" ? 4 : 10;
// Compared against when the account does not exist, so both answers take the same time.
const DUMMY_HASH = bcrypt.hashSync("no such account", ROUNDS);

const taken = {
  email: () => new HttpError(409, "EMAIL_TAKEN", "This email already has an account"),
  username: () => new HttpError(409, "USERNAME_TAKEN", "This username is taken"),
};

export default function authRoutes(limits) {
  const router = Router();

  router.get("/options", (req, res) => res.json({ demo: env.demoMode }));

  // Signs the visitor in to a private copy of the sample conversations.
  router.post("/demo", limits.demo, async (req, res) => {
    if (!env.demoMode) throw notFound();
    const guest = await createSandbox(demoSchema.parse(req.body ?? {}).lang);
    startSession(res, guest);
    res.status(201).json({ user: ownUser(guest) });
  });

  router.post("/register", limits.register, async (req, res) => {
    const { password, ...profile } = registerSchema.parse(req.body);
    const clash = await User.findOne({ $or: [{ email: profile.email }, { username: profile.username }] }).lean();
    if (clash) throw clash.email === profile.email ? taken.email() : taken.username();
    let user;
    try {
      user = await User.create({
        ...profile,
        password: await bcrypt.hash(password, ROUNDS),
        connectCode: await generateUniqueCode(),
      });
    } catch (error) {
      const field = error.code === 11000 && Object.keys(error.keyPattern ?? {})[0];
      if (taken[field]) throw taken[field]();
      throw error;
    }
    startSession(res, user);
    res.status(201).json({ user: ownUser(user) });
  });

  router.post("/login", limits.login, async (req, res) => {
    const { identifier, password } = loginSchema.parse(req.body);
    const email = identifier.toLowerCase();
    const user = await User.findOne(identifier.includes("@") ? { email } : { username: { $in: [identifier, email] } });
    const matches = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
    if (!user || !matches) throw new HttpError(401, "BAD_CREDENTIALS", "The email or password is wrong");
    startSession(res, user);
    res.json({ user: ownUser(user) });
  });

  // Open to everyone: a browser with a dead session must still be able to clear it.
  router.post("/logout", (req, res) => {
    endSession(res);
    res.json({ ok: true });
  });

  router.get("/me", requireAuth, (req, res) => res.json({ user: ownUser(req.user) }));

  router.post("/socket-ticket", requireAuth, (req, res) => {
    res.set("Cache-Control", "no-store").json({ ticket: socketTicket(req.user, req.sessionExpiresAt) });
  });

  router.post("/password", requireAuth, limits.account, async (req, res) => {
    const { currentPassword, newPassword } = passwordSchema.parse(req.body);
    const user = await User.findById(req.user._id);
    if (!(await bcrypt.compare(currentPassword, user.password))) {
      throw badRequest("WRONG_PASSWORD", "The current password is wrong");
    }
    user.password = await bcrypt.hash(newPassword, ROUNDS);
    await renewSession(res, user);
  });

  router.post("/logout-all", requireAuth, limits.account, async (req, res) => {
    await renewSession(res, await User.findById(req.user._id));
  });

  return router;
}

/** Ends every session, then gives this browser a new one. */
async function renewSession(res, user) {
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();
  startSession(res, user);
  disconnectUser(user._id);
  res.json({ user: ownUser(user) });
}
