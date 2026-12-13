import test from "node:test";
import assert from "node:assert/strict";

const { default: User } = await import("../models/User.js");
const { default: generateUniqueCode } = await import("../utils/generateUniqueCode.js");

test("generates a 6-digit numeric Connect ID", async () => {
  User.exists = async () => null;
  for (let i = 0; i < 50; i++) {
    assert.match(await generateUniqueCode(), /^\d{6}$/);
  }
});

test("retries until it finds a code nobody uses", async () => {
  let calls = 0;
  User.exists = async () => (++calls < 3 ? { _id: "taken" } : null);
  const code = await generateUniqueCode();
  assert.match(code, /^\d{6}$/);
  assert.equal(calls, 3);
});
