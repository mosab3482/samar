import { existsSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import EmailCode from "../models/EmailCode.js";
import User from "../models/User.js";
import { codeMail } from "../services/codeMail.js";
import { mailCode } from "../services/mail.js";
import { startTestServer } from "./helpers.js";
import { openMailbox } from "./mailbox.js";

const wrong = (code) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
/** The parts of a mail as they are read, whichever way they were packed. */
const decoded = (raw) =>
  raw.split(/\r\n--[^\r\n]*\r\n/).map((part) => {
    const body = part.slice(part.indexOf("\r\n\r\n") + 4);
    if (/transfer-encoding: base64/i.test(part)) return Buffer.from(body, "base64").toString();
    return body.replace(/=\r\n/g, "").replace(/=([\dA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }).join("\n");
const answer = ({ status, data }) => [status, data.code];

describe("codes by email", () => {
  let server;
  let mailbox;
  before(async () => {
    mailbox = await openMailbox();
    server = await startTestServer({
      name: "mail", env: { SMTP_URL: mailbox.url, MAIL_FROM: "Another project <hello@samar.example>", DEMO_MODE: "true" },
    });
  });
  after(async () => {
    await server.stop();
    await mailbox.close();
  });

  const details = (username, extra) => ({
    fullName: "Layla Hassan", username, email: `${username}@example.com`, password: "correct-horse", lang: "en", ...extra,
  });
  const signUp = async (username, extra) => {
    const c = server.client();
    const { status, data } = await c.post("/auth/register", details(username, extra));
    assert.equal(status, 202, JSON.stringify(data));
    return Object.assign(c, { pending: data.verify.id, email: details(username, extra).email });
  };
  const member = async (username) => {
    const c = await signUp(username);
    const { status, data } = await c.post("/auth/register/verify", { id: c.pending, code: await mailbox.code(c.email) });
    assert.equal(status, 201, JSON.stringify(data));
    return Object.assign(c, { user: data.user });
  };
  const forget = async (identifier) => {
    const c = server.client();
    const { status, data } = await c.post("/auth/password/forgot", { identifier, lang: "en" });
    assert.equal(status, 202, JSON.stringify(data));
    return Object.assign(c, { pending: data.reset.id });
  };

  test("the site is told that mail works", async () => {
    assert.equal((await server.client().get("/auth/options")).data.mail, true);
  });

  test("an account exists only after its address is confirmed", async () => {
    const c = await signUp("layla");
    assert.equal(c.cookie, "");
    assert.equal(await User.countDocuments({ username: "layla" }), 0);
    assert.equal((await c.post("/auth/login", { identifier: "layla", password: "correct-horse" })).status, 401);

    const { status, data } = await c.post("/auth/register/verify", { id: c.pending, code: await mailbox.code(c.email) });
    assert.equal(status, 201);
    assert.equal(data.user.username, "layla");
    assert.equal((await c.get("/auth/me")).data.user.id, data.user.id);
    assert.equal((await server.client().post("/auth/login", { identifier: "layla", password: "correct-horse" })).status, 200);
  });

  test("a code works once", async () => {
    const c = await member("once");
    const again = await server.client().post("/auth/register/verify", { id: c.pending, code: await mailbox.code(c.email) });
    assert.deepEqual(answer(again), [400, "CODE_EXPIRED"]);
  });

  test("the code used at the same moment makes one account", async () => {
    const c = await signUp("rush");
    const code = await mailbox.code(c.email);
    const tries = await Promise.all([1, 2, 3].map(() => server.client().post("/auth/register/verify", { id: c.pending, code })));
    assert.deepEqual(tries.map(({ status }) => status).sort(), [201, 400, 400]);
  });

  test("five wrong guesses end a code, even the right one", async () => {
    const c = await signUp("guessed");
    const code = await mailbox.code(c.email);
    for (let i = 0; i < 5; i++) {
      assert.deepEqual(answer(await c.post("/auth/register/verify", { id: c.pending, code: wrong(code) })), [400, "CODE_WRONG"]);
    }
    assert.deepEqual(answer(await c.post("/auth/register/verify", { id: c.pending, code })), [400, "CODE_EXPIRED"]);
  });

  test("guesses sent together are counted one by one", async () => {
    const c = await signUp("burst");
    const code = await mailbox.code(c.email);
    const tries = await Promise.all(Array.from({ length: 20 }, () => c.post("/auth/register/verify", { id: c.pending, code: wrong(code) })));
    assert.equal(tries.filter(({ data }) => data.code === "CODE_WRONG").length, 5);
  });

  test("a code ends after ten minutes", async () => {
    const c = await signUp("late");
    const code = await mailbox.code(c.email);
    const { expiresAt } = await EmailCode.findById(c.pending);
    assert.ok(Math.abs(expiresAt - Date.now() - 600_000) < 10_000);
    await EmailCode.updateOne({ _id: c.pending }, { expiresAt: new Date(Date.now() - 1) });
    assert.deepEqual(answer(await c.post("/auth/register/verify", { id: c.pending, code })), [400, "CODE_EXPIRED"]);
  });

  test("a new code replaces the one before", async () => {
    const c = await signUp("again");
    const first = await mailbox.code(c.email);
    const { status, data } = await c.post("/auth/register/resend", { id: c.pending, lang: "en" });
    assert.equal(status, 202);
    const second = await mailbox.code(c.email, 2);
    assert.deepEqual(answer(await c.post("/auth/register/verify", { id: c.pending, code: first })), [400, "CODE_EXPIRED"]);
    assert.equal((await c.post("/auth/register/verify", { id: data.verify.id, code: second })).status, 201);
  });

  test("someone else who signs up with your address cannot use the code you type", async () => {
    const thief = await signUp("thief", { email: "victim@example.com" });
    const victim = await signUp("victim", { email: "victim@example.com" });
    const code = await mailbox.code("victim@example.com", 2);
    assert.deepEqual(answer(await thief.post("/auth/register/verify", { id: thief.pending, code })), [400, "CODE_WRONG"]);
    assert.equal((await victim.post("/auth/register/verify", { id: victim.pending, code })).status, 201);
    assert.equal((await User.findOne({ email: "victim@example.com" })).username, "victim");
    // The code meant for the thief is of no use either, now that the address has an owner.
    const theirs = mailbox.to("victim@example.com")[0].subject.match(/\d{6}/)[0];
    assert.deepEqual(answer(await thief.post("/auth/register/verify", { id: thief.pending, code: theirs })), [409, "EMAIL_TAKEN"]);
  });

  test("a username taken while you looked for the code is a clear answer", async () => {
    const slow = await signUp("wanted", { email: "slow@example.com" });
    const quick = await signUp("wanted", { email: "quick@example.com" });
    assert.equal((await quick.post("/auth/register/verify", { id: quick.pending, code: await mailbox.code("quick@example.com") })).status, 201);
    const late = await slow.post("/auth/register/verify", { id: slow.pending, code: await mailbox.code("slow@example.com") });
    assert.deepEqual(answer(late), [409, "USERNAME_TAKEN"]);
  });

  test("nobody can be flooded with mail, not even by requests sent together", async () => {
    const tries = await Promise.all(
      Array.from({ length: 12 }, (_, i) => server.client().post("/auth/register", details(`flood${i}`, { email: "flooded@example.com" }))),
    );
    const sent = tries.filter(({ status }) => status === 202).length;
    assert.ok(sent <= 5, `${sent} were accepted`);
    assert.ok(tries.every(({ status, data }) => status === 202 || data.code === "RATE_LIMITED"));
    for (let i = 0; i < 6; i++) await server.client().post("/auth/register", details(`more${i}`, { email: "flooded@example.com" }));
    assert.equal(mailbox.to("flooded@example.com").length, 5);
  });

  test("neither the code nor the password is stored as it is", async () => {
    const c = await signUp("stored");
    const code = await mailbox.code(c.email);
    const kept = JSON.stringify(await EmailCode.findById(c.pending).lean());
    assert.equal(kept.includes(code), false);
    assert.equal(kept.includes("correct-horse"), false);
    await c.post("/auth/register/verify", { id: c.pending, code });
    assert.equal((await EmailCode.findById(c.pending).lean()).signup, undefined);
  });

  test("the mail repeats nothing that a stranger typed", async () => {
    await signUp("spammer", { fullName: "Win money at evil.example" });
    await mailbox.code("spammer@example.com");
    const [mail] = mailbox.to("spammer@example.com");
    assert.equal(mail.from, "Samar <hello@samar.example>");
    assert.doesNotMatch(mail.raw, /evil|money|spammer(?!@)/);
  });

  test("the sender is always called Samar, whatever name the setting has", async () => {
    await signUp("named");
    await mailbox.code("named@example.com");
    assert.equal(mailbox.to("named@example.com")[0].from, "Samar <hello@samar.example>");
  });

  test("the setting may be the address alone", async () => {
    const before = process.env.MAIL_FROM;
    process.env.MAIL_FROM = "hello@samar.example";
    try {
      await mailCode({ to: "bare@example.com", code: "123456", purpose: "signup", lang: "en" });
      assert.equal(mailbox.to("bare@example.com")[0].from, "Samar <hello@samar.example>");
    } finally {
      process.env.MAIL_FROM = before;
    }
  });

  test("the mail speaks the language of the page", async () => {
    await signUp("arabic", { lang: "ar" });
    await mailbox.code("arabic@example.com");
    const [{ subject, from }] = mailbox.to("arabic@example.com");
    assert.match(subject, /سمر/);
    assert.equal(from, "Samar <hello@samar.example>"); // the name is the same in every language
  });

  test("when the mail cannot be sent, the person is told", async () => {
    mailbox.refuse(true);
    try {
      assert.deepEqual(answer(await server.client().post("/auth/register", details("nomail"))), [503, "MAIL_FAILED"]);
    } finally {
      mailbox.refuse(false);
    }
  });

  test("the log says why a mail failed, without the address", async (t) => {
    const log = t.mock.method(console, "error", () => {});
    mailbox.refuse(true);
    try {
      await server.client().post("/auth/register", details("unlogged"));
    } finally {
      mailbox.refuse(false);
    }
    const written = log.mock.calls.map(({ arguments: words }) => words.join(" ")).join();
    assert.match(written, /550/);
    assert.doesNotMatch(written, /unlogged/);
  });

  test("the whole site sends a limited number of codes an hour", async () => {
    const others = Array.from({ length: 100 }, (_, i) => ({
      purpose: "signup", key: `crowd${i}@example.com`, codeHash: "x", expiresAt: new Date(),
    }));
    const made = await EmailCode.insertMany(others);
    try {
      assert.deepEqual(answer(await server.client().post("/auth/register", details("crowded"))), [429, "RATE_LIMITED"]);
    } finally {
      await EmailCode.deleteMany({ _id: { $in: made.map(({ _id }) => _id) } });
    }
  });

  test("in production nothing is sent without encryption", async () => {
    const before = { NODE_ENV: process.env.NODE_ENV, SMTP_URL: process.env.SMTP_URL };
    Object.assign(process.env, { NODE_ENV: "production", SMTP_URL: `${mailbox.url}/?plain` });
    try {
      await assert.rejects(mailCode({ to: "plain@example.com", code: "123456", purpose: "signup", lang: "en" }), /STARTTLS|TLS/i);
      assert.equal(mailbox.to("plain@example.com").length, 0);
    } finally {
      Object.assign(process.env, before);
    }
  });

  test("a forgotten password is replaced and every old session ends", async () => {
    const laptop = await member("forgetful");
    const phone = await forget("forgetful@example.com");
    const code = await mailbox.code("forgetful@example.com", 2);
    const { status, data } = await phone.post("/auth/password/reset", { id: phone.pending, code, newPassword: "another-horse" });
    assert.equal(status, 200);
    assert.equal(data.user.id, laptop.user.id);
    assert.equal((await phone.get("/auth/me")).status, 200);
    assert.equal((await laptop.get("/auth/me")).status, 401);
    const login = (password) => server.client().post("/auth/login", { identifier: "forgetful", password });
    assert.equal((await login("correct-horse")).status, 401);
    assert.equal((await login("another-horse")).status, 200);
  });

  test("one reset ends the other codes that were waiting", async () => {
    await member("twice");
    const older = await forget("twice");
    const olderCode = await mailbox.code("twice@example.com", 2);
    const newer = await forget("twice");
    const newerCode = await mailbox.code("twice@example.com", 3);
    assert.equal((await newer.post("/auth/password/reset", { id: newer.pending, code: newerCode, newPassword: "another-horse" })).status, 200);
    const late = await older.post("/auth/password/reset", { id: older.pending, code: olderCode, newPassword: "a-third-horse" });
    assert.deepEqual(answer(late), [400, "CODE_EXPIRED"]);
  });

  test("a password that is too short does not use up the code", async () => {
    await member("short");
    const c = await forget("short");
    const code = await mailbox.code("short@example.com", 2);
    assert.deepEqual(answer(await c.post("/auth/password/reset", { id: c.pending, code, newPassword: "abc" })), [400, "VALIDATION"]);
    assert.equal((await c.post("/auth/password/reset", { id: c.pending, code, newPassword: "another-horse" })).status, 200);
  });

  test("a name without an account gets the same answers as one with an account", async () => {
    await member("known");
    const trace = async (identifier) => {
      const c = await forget(identifier);
      const seen = [Object.keys((await c.post("/auth/password/forgot", { identifier, lang: "en" })).data.reset)];
      for (let i = 0; i < 6; i++) seen.push(answer(await c.post("/auth/password/reset", { id: c.pending, code: "000000", newPassword: "another-horse" })));
      for (let i = 0; i < 4; i++) seen.push((await c.post("/auth/password/forgot", { identifier, lang: "en" })).status);
      return seen;
    };
    assert.deepEqual(await trace("nobody@example.com"), await trace("known@example.com"));
    assert.equal(mailbox.to("nobody@example.com").length, 0);
  });

  test("a code for one purpose is no use for the other", async () => {
    const signup = await signUp("mixed");
    const code = await mailbox.code("mixed@example.com");
    const crossed = await signup.post("/auth/password/reset", { id: signup.pending, code, newPassword: "another-horse" });
    assert.deepEqual(answer(crossed), [400, "CODE_EXPIRED"]);
  });

  test("a trial account cannot be recovered", async () => {
    const guest = server.client();
    const { data } = await guest.post("/auth/demo", { lang: "en" });
    const before = mailbox.mails.length;
    await forget(data.user.username);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(mailbox.mails.length, before);
  });

  test("query operators are refused", async () => {
    const c = server.client();
    assert.equal((await c.post("/auth/register/verify", { id: { $gt: "" }, code: "123456" })).status, 400);
    assert.equal((await c.post("/auth/password/reset", { id: "x", code: { $gt: "" }, newPassword: "another-horse" })).status, 400);
    assert.equal((await c.post("/auth/password/forgot", { identifier: { $gt: "" } })).status, 400);
  });
});

describe("how a code mail looks", () => {
  const site = "https://samar.example";
  const all = ["signup", "reset"].flatMap((purpose) => ["ar", "en"].map((lang) => ({ purpose, lang })));
  const look = (kind) => codeMail({ code: "048213", site, ...kind });
  const pictures = (html) => [...html.matchAll(/<img[^>]*>/g)].map(([tag]) => ({
    src: tag.match(/src="([^"]*)"/)[1], alt: tag.match(/alt="([^"]*)"/)?.[1],
  }));

  test("the pictures come from the site and exist", () => {
    for (const kind of all) {
      const found = pictures(look(kind).html);
      assert.equal(found.length, 2);
      for (const { src } of found) {
        assert.ok(src.startsWith(`${site}/mail/`), src);
        assert.ok(existsSync(new URL(`../../frontend/public${src.slice(site.length)}`, import.meta.url)), src);
      }
    }
  });

  test("each purpose and language has its own scene, and says it in words when pictures are blocked", () => {
    const scenes = all.map((kind) => pictures(look(kind).html)[0]);
    assert.equal(new Set(scenes.map(({ src }) => src)).size, 4);
    assert.equal(new Set(scenes.map(({ alt }) => alt)).size, 4);
    assert.ok(scenes.every(({ alt }) => alt));
  });

  test("the six windows still copy as one code", () => {
    for (const kind of all) {
      const { html } = look(kind);
      assert.equal((html.match(/class="w"/g) ?? []).length, 6);
      assert.match(html.replace(/<[^>]*>/g, ""), /(?<!\d)048213(?!\d)/);
    }
  });

  test("it says the same with and without the design", () => {
    for (const kind of all) {
      const { text, html } = look(kind);
      const plain = html.replace(/<[^>]*>/g, "");
      for (const line of text.split("\n\n")) assert.ok(plain.includes(line), line);
    }
  });

  test("there is nothing to click, so a link in a mail like this is never ours", () => {
    for (const kind of all) assert.doesNotMatch(look(kind).html, /<a\b|<form|<script/i);
  });

  test("the scene that is sent is the one for the page's language", async () => {
    const mailbox = await openMailbox();
    const before = { SMTP_URL: process.env.SMTP_URL, MAIL_FROM: process.env.MAIL_FROM, CLIENT_ORIGIN: process.env.CLIENT_ORIGIN };
    Object.assign(process.env, { SMTP_URL: mailbox.url, MAIL_FROM: "Samar <hello@samar.example>", CLIENT_ORIGIN: `${site}/,https://other.example` });
    try {
      await mailCode({ to: "seen@example.com", code: "048213", purpose: "reset", lang: "ar" });
      const [{ raw }] = mailbox.to("seen@example.com");
      assert.match(decoded(raw), /https:\/\/samar\.example\/mail\/reset-ar\.jpg/);
    } finally {
      for (const [key, value] of Object.entries(before)) value === undefined ? delete process.env[key] : (process.env[key] = value);
      await mailbox.close();
    }
  });
});

describe("without a mail server", () => {
  let server;
  before(async () => (server = await startTestServer({ name: "nomail" })));
  after(() => server.stop());

  test("signing up works at once, and recovery is not offered", async () => {
    assert.equal((await server.client().get("/auth/options")).data.mail, false);
    await server.client().register("direct");
    assert.equal((await server.client().post("/auth/password/forgot", { identifier: "direct" })).status, 404);
  });
});
