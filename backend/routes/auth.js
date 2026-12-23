import bcrypt from "bcryptjs";
import { Router } from "express";
import { env } from "../config/env.js";
import requireAuth from "../middlewares/auth.js";
import User from "../models/User.js";
import { disconnectUser } from "../realtime/hub.js";
import { createSandbox } from "../services/demo.js";
import { codeExpired, createCode, forgetCode, redeemCode, retire, waitingSignup } from "../services/emailCodes.js";
import { mailCode } from "../services/mail.js";
import { ownUser } from "../services/serialize.js";
import { endSession, socketTicket, startSession } from "../services/session.js";
import { HttpError, badRequest, notFound } from "../utils/errors.js";
import generateUniqueCode from "../utils/generateUniqueCode.js";
import {
  demoSchema,
  forgotSchema,
  loginSchema,
  passwordSchema,
  registerSchema,
  resendSchema,
  resetSchema,
  verifySchema,
} from "../utils/schemas.js";

const ROUNDS = process.env.NODE_ENV === "test" ? 4 : 10;
// Compared against when the account does not exist, so both answers take the same time.
const DUMMY_HASH = bcrypt.hashSync("no such account", ROUNDS);

const taken = {
  email: () => new HttpError(409, "EMAIL_TAKEN", "This email already has an account"),
  username: () => new HttpError(409, "USERNAME_TAKEN", "This username is taken"),
};

export default function authRoutes(limits) {
  const router = Router();

  router.get("/options", (req, res) => res.json({ demo: env.demoMode, mail: env.mailOn }));

  // Signs the visitor in to a private copy of the sample conversations.
  router.post("/demo", limits.demo, async (req, res) => {
    if (!env.demoMode) throw notFound();
    const guest = await createSandbox(demoSchema.parse(req.body ?? {}).lang);
    startSession(res, guest);
    res.status(201).json({ user: ownUser(guest) });
  });

  router.post("/register", limits.register, async (req, res) => {
    const { password, lang, ...profile } = registerSchema.parse(req.body);
    const clash = await User.findOne({ $or: [{ email: profile.email }, { username: profile.username }] }).lean();
    if (clash) throw clash.email === profile.email ? taken.email() : taken.username();
    const signup = { ...profile, password: await bcrypt.hash(password, ROUNDS) };
    if (env.mailOn) return res.status(202).json({ verify: { id: await sendSignupCode(signup, lang) } });
    await openAccount(res, signup);
  });

  router.post("/register/resend", limits.register, async (req, res) => {
    const { id, lang } = resendSchema.parse(req.body);
    const signup = await waitingSignup(id);
    if (!signup) throw codeExpired();
    const newId = await sendSignupCode(signup, lang);
    await retire({ _id: id });
    res.status(202).json({ verify: { id: newId } });
  });

  router.post("/register/verify", limits.code, async (req, res) => {
    const { id, code } = verifySchema.parse(req.body);
    await openAccount(res, (await redeemCode("signup", id, code)).signup);
  });

  router.post("/login", limits.login, async (req, res) => {
    const { identifier, password } = loginSchema.parse(req.body);
    const user = await accountNamed(identifier);
    const matches = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
    if (!user || !matches) throw new HttpError(401, "BAD_CREDENTIALS", "The email or password is wrong");
    startSession(res, user);
    res.json({ user: ownUser(user) });
  });

  // Whether the name has an account is not told: not by the answer, its timing, or how often one may ask.
  router.post("/password/forgot", limits.forgot, async (req, res) => {
    if (!env.mailOn) throw notFound();
    const { identifier, lang } = forgotSchema.parse(req.body);
    const user = await accountNamed(identifier);
    const { id, code } = await createCode({ purpose: "reset", key: identifier.toLowerCase(), user: user?._id });
    res.status(202).json({ reset: { id } });
    if (!user || user.demo) return;
    mailCode({ to: user.email, code, purpose: "reset", lang }).catch((error) =>
      console.error(`A password code was not sent: ${error.message}`),
    );
  });

  router.post("/password/reset", limits.code, async (req, res) => {
    const { id, code, newPassword } = resetSchema.parse(req.body);
    const { user: userId } = await redeemCode("reset", id, code);
    const user = userId && (await User.findById(userId));
    if (!user || user.demo) throw codeExpired();
    await setPassword(res, user, newPassword);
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
    await setPassword(res, user, newPassword);
  });

  router.post("/logout-all", requireAuth, limits.account, async (req, res) => {
    await renewSession(res, await User.findById(req.user._id));
  });

  return router;
}

const accountNamed = (identifier) => {
  const lower = identifier.toLowerCase();
  return User.findOne(identifier.includes("@") ? { email: lower } : { username: { $in: [identifier, lower] } });
};

/** Nothing is saved as an account until the code comes back, so nobody can hold an address that is not theirs. */
async function sendSignupCode(signup, lang) {
  const { id, code } = await createCode({ purpose: "signup", key: signup.email, signup });
  try {
    await mailCode({ to: signup.email, code, purpose: "signup", lang });
  } catch (error) {
    console.error(`A sign-up code was not sent: ${error.message}`);
    await forgetCode(id);
    // Not 502: hosts in front of the server replace that answer with a page of their own.
    throw new HttpError(503, "MAIL_FAILED", "The email could not be sent");
  }
  return id;
}

async function openAccount(res, signup) {
  let user;
  try {
    user = await User.create({ ...signup, connectCode: await generateUniqueCode() });
  } catch (error) {
    const field = error.code === 11000 && Object.keys(error.keyPattern ?? {})[0];
    if (taken[field]) throw taken[field]();
    throw error;
  }
  startSession(res, user);
  res.status(201).json({ user: ownUser(user) });
}

async function setPassword(res, user, password) {
  user.password = await bcrypt.hash(password, ROUNDS);
  await retire({ purpose: "reset", user: user._id });
  await renewSession(res, user);
}

/** Ends every session, then gives this browser a new one. */
async function renewSession(res, user) {
  user.tokenVersion = (user.tokenVersion ?? 0) + 1;
  await user.save();
  startSession(res, user);
  disconnectUser(user._id);
  res.json({ user: ownUser(user) });
}
