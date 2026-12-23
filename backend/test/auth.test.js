import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { startTestServer } from "./helpers.js";

describe("auth", () => {
  let server;
  before(async () => (server = await startTestServer({ name: "auth" })));
  after(() => server.stop());

  test("registering signs you in and never returns the password", async () => {
    const c = await server.client().register("layla");
    assert.equal(c.user.username, "layla");
    assert.match(c.user.connectCode, /^\d{6}$/);
    assert.equal("password" in c.user, false);
    assert.equal((await c.get("/auth/me")).data.user.id, c.user.id);
  });

  test("a short username is a clear 400, not a server error", async () => {
    const { status, data } = await server.client().post("/auth/register", {
      fullName: "Al", username: "al", email: "al@example.com", password: "correct-horse",
    });
    assert.equal(status, 400);
    assert.equal(data.code, "VALIDATION");
    assert.ok(data.fields.username);
  });

  test("email and username are unique, whatever the letter case", async () => {
    await server.client().register("omar");
    const base = { fullName: "Omar", password: "correct-horse" };
    const sameEmail = await server.client().post("/auth/register", { ...base, username: "omar2", email: "OMAR@example.com" });
    const sameName = await server.client().post("/auth/register", { ...base, username: "omar", email: "x@example.com" });
    assert.deepEqual([sameEmail.status, sameEmail.data.code], [409, "EMAIL_TAKEN"]);
    assert.deepEqual([sameName.status, sameName.data.code], [409, "USERNAME_TAKEN"]);
  });

  test("simultaneous registrations with one email create one account", async () => {
    const attempt = (n) => server.client().post("/auth/register", {
      fullName: "Twin", username: `twin${n}`, email: "twin@example.com", password: "correct-horse",
    });
    const statuses = (await Promise.all([attempt(1), attempt(2), attempt(3)])).map((r) => r.status).sort();
    assert.deepEqual(statuses, [201, 409, 409]);
  });

  test("login works with email or username and refuses query operators", async () => {
    const c = await server.client().register("salma");
    const password = c.credentials.password;
    assert.equal((await server.client().post("/auth/login", { identifier: "salma", password })).status, 200);
    assert.equal((await server.client().post("/auth/login", { identifier: "Salma@Example.com", password })).status, 200);
    assert.equal((await server.client().post("/auth/login", { identifier: "salma", password: "wrong-password" })).status, 401);
    assert.equal((await server.client().post("/auth/login", { identifier: { $gt: "" }, password })).status, 400);
  });

  test("changing the password signs other devices out and keeps this one", async () => {
    const laptop = await server.client().register("huda");
    const phone = server.client();
    await phone.post("/auth/login", laptop.credentials);
    const wrong = await laptop.post("/auth/password", { currentPassword: "nope-nope", newPassword: "another-horse" });
    assert.deepEqual([wrong.status, wrong.data.code], [400, "WRONG_PASSWORD"]);
    assert.equal((await laptop.post("/auth/password", { currentPassword: "correct-horse", newPassword: "another-horse" })).status, 200);
    assert.equal((await phone.get("/auth/me")).status, 401);
    assert.equal((await laptop.get("/auth/me")).status, 200);
  });

  test("logging out works even when the session is already invalid", async () => {
    assert.equal((await server.client().post("/auth/logout")).status, 200);
  });

  test("writes from another site are refused", async () => {
    const c = await server.client().register("nour");
    const evil = await c.post("/auth/logout-all", {}, { origin: "https://evil.example" });
    assert.deepEqual([evil.status, evil.data.code], [403, "BAD_ORIGIN"]);
    assert.equal((await c.get("/auth/me")).status, 200);
  });

  test("a WebSocket from another site is refused even with a valid cookie", async () => {
    const c = await server.client().register("rami");
    await assert.rejects(c.connect({ origin: "https://evil.example" }));
  });

  test("profile and privacy can be edited; a new Connect ID replaces the old one", async () => {
    const c = await server.client().register("dina");
    const { data } = await c.patch("/users/me", { fullName: "دينا", bio: "أهلاً", privacy: { presence: false } });
    assert.equal(data.user.fullName, "دينا");
    assert.deepEqual(data.user.privacy, { presence: false, readReceipts: true, findable: true });
    const renewed = await c.post("/users/me/connect-code");
    assert.notEqual(renewed.data.user.connectCode, c.user.connectCode);
  });
});
