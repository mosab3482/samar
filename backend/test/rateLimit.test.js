import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { startTestServer } from "./helpers.js";

describe("rateLimit", () => {
  let server;
  before(async () => (server = await startTestServer({ name: "limits", rateLimits: true, env: { TRUST_PROXY: "1" } })));
  after(() => server.stop());

  test("guessing a password is cut off", async () => {
    await server.client().register("target");
    const statuses = [];
    for (let i = 0; i < 12; i++) {
      statuses.push((await server.client().post("/auth/login", { identifier: "target", password: `guess-${i}` })).status);
    }
    assert.equal(statuses[0], 401);
    assert.equal(statuses.at(-1), 429);
  });

  test("spelling the same name differently does not buy more guesses", async () => {
    await server.client().register("spaced");
    const spellings = ["spaced", " spaced", "spaced ", "SPACED", "\tspaced", "  Spaced  "];
    let last;
    for (let i = 0; i < 12; i++) {
      last = await server.client().post("/auth/login", { identifier: spellings[i % spellings.length], password: `guess-${i}` });
    }
    assert.equal(last.status, 429);
  });

  // Behind proxies, a visitor who reaches the server directly can claim any address.
  const fromManyAddresses = async (times, path, body) => {
    const answers = await Promise.all(
      Array.from({ length: times }, (_, i) =>
        server.client().post(path, body, { "x-forwarded-for": `10.1.${i >> 8}.${i & 255}` }),
      ),
    );
    return answers.filter(({ status }) => status === 429).length;
  };

  test("claiming other addresses does not buy more guesses at one account", async () => {
    await server.client().register("hunted");
    assert.equal(await fromManyAddresses(55, "/auth/login", { identifier: "hunted", password: "guess" }), 5);
  });

  test("claiming other addresses does not buy endless trials", async () => {
    assert.equal(await fromManyAddresses(205, "/auth/demo", {}), 5);
  });

  test("guessing Connect IDs is cut off", async () => {
    const c = await server.client().register("prober");
    let last;
    for (let i = 0; i < 45; i++) {
      last = await c.post("/friends/requests", { connectCode: String(100000 + i) });
    }
    assert.deepEqual([last.status, last.data.code], [429, "RATE_LIMITED"]);
  });
});
