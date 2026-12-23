import { mock, test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET = "test-secret-for-integration-tests";

const { default: authMiddleware } = await import("../middlewares/auth.js");
const { default: User } = await import("../models/User.js");

const makeRes = () => {
  const res = { statusCode: null, body: null };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  return res;
};

const stubUser = (result) => {
  mock.method(User, "findById", () => ({ select: async () => result }), { times: 1 });
};

test("rejects requests without a cookie", async () => {
  const res = makeRes();
  await authMiddleware({ cookies: {} }, res, () => assert.fail("next must not run"));
  assert.equal(res.statusCode, 401);
});

test("rejects a tampered token with 401 (not 500)", async () => {
  const bad = jwt.sign({ userId: "u1" }, "another-secret");
  const res = makeRes();
  await authMiddleware({ cookies: { jwt: bad } }, res, () => assert.fail("next must not run"));
  assert.equal(res.statusCode, 401);
});

test("rejects an expired token with 401", async () => {
  const expired = jwt.sign({ userId: "u1" }, process.env.JWT_SECRET, { expiresIn: -10 });
  const res = makeRes();
  await authMiddleware({ cookies: { jwt: expired } }, res, () => assert.fail("next must not run"));
  assert.equal(res.statusCode, 401);
});

test("rejects a valid token whose user no longer exists", async () => {
  stubUser(null);
  const token = jwt.sign({ userId: "ghost" }, process.env.JWT_SECRET);
  const res = makeRes();
  await authMiddleware({ cookies: { jwt: token } }, res, () => assert.fail("next must not run"));
  assert.equal(res.statusCode, 401);
});

test("attaches the user and continues for a valid token", async () => {
  stubUser({ _id: "u1", username: "alice" });
  const token = jwt.sign({ userId: "u1" }, process.env.JWT_SECRET);
  const req = { cookies: { jwt: token } };
  let called = false;
  await authMiddleware(req, makeRes(), () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.user.username, "alice");
});
