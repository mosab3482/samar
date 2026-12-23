import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { befriend, startTestServer } from "./helpers.js";

// Redis is pointed at a closed port on purpose: chat has to survive without it.
describe("presence", () => {
  let server;
  before(async () => (server = await startTestServer({ name: "presence", env: { REDIS_URI: "redis://127.0.0.1:1" } })));
  after(() => server.stop());

  const peerOf = async (c) => (await c.get("/conversations")).data.conversations[0].peer;

  test("friends see each other come and go, with a last-seen time", async () => {
    const [a, b] = [await server.client().register(), await server.client().register()];
    await befriend(a, b);
    await a.connect();
    const online = a.next("presence", (p) => p.online);
    await b.connect();
    assert.equal((await online).userId, b.user.id);
    assert.equal((await peerOf(a)).online, true);

    const offline = a.next("presence", (p) => !p.online);
    b.socket.disconnect();
    assert.ok((await offline).lastSeenAt);
    const peer = await peerOf(a);
    assert.equal(peer.online, false);
    assert.ok(peer.lastSeenAt);
  });

  test("hiding presence is mutual", async () => {
    const [a, b] = [await server.client().register(), await server.client().register()];
    await befriend(a, b);
    await b.patch("/users/me", { privacy: { presence: false } });
    await Promise.all([a.connect(), b.connect()]);
    assert.deepEqual([(await peerOf(a)).online, (await peerOf(b)).online], [false, false]);
  });
});
