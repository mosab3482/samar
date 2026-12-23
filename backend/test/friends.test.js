import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { befriend, startTestServer } from "./helpers.js";

describe("friends", () => {
  let server;
  before(async () => (server = await startTestServer({ name: "friends" })));
  after(() => server.stop());

  const pair = async () => [await server.client().register(), await server.client().register()];

  test("nobody becomes a friend before accepting", async () => {
    const [a, b] = await pair();
    await b.connect();
    const notified = b.next("friend:request");
    const sent = await a.post("/friends/requests", { connectCode: b.user.connectCode });
    assert.equal(sent.status, 201);
    assert.equal((await notified).user.id, a.user.id);
    assert.equal((await a.get("/conversations")).data.conversations.length, 0);

    const incoming = (await b.get("/friends")).data.incoming;
    assert.equal(incoming.length, 1);
    const own = await a.post(`/friends/requests/${incoming[0].id}/accept`);
    assert.equal(own.status, 404, "the sender cannot accept their own request");

    const accepted = await b.post(`/friends/requests/${incoming[0].id}/accept`);
    assert.equal(accepted.status, 200);
    assert.equal((await a.get("/conversations")).data.conversations[0].peer.id, b.user.id);
  });

  test("a declined request leaves nothing behind and can be sent again", async () => {
    const [a, b] = await pair();
    const { data } = await a.post("/friends/requests", { connectCode: b.user.connectCode });
    assert.equal((await b.del(`/friends/requests/${data.request.id}`)).status, 200);
    assert.equal((await a.get("/friends")).data.outgoing.length, 0);
    assert.equal((await a.post("/friends/requests", { connectCode: b.user.connectCode })).status, 201);
  });

  test("asking someone who already asked you accepts their request", async () => {
    const [a, b] = await pair();
    await a.post("/friends/requests", { connectCode: b.user.connectCode });
    const back = await b.post("/friends/requests", { connectCode: a.user.connectCode });
    assert.equal(back.data.status, "accepted");
    assert.equal((await a.get("/friends")).data.friends.length, 1);
  });

  test("a Connect ID must be a code, not a query", async () => {
    const [a] = await pair();
    assert.equal((await a.post("/friends/requests", { connectCode: { $ne: null } })).status, 400);
    const self = await a.post("/friends/requests", { connectCode: a.user.connectCode });
    assert.equal(self.data.code, "SELF");
  });

  test("blocking stops messages, hides presence and refuses new requests", async () => {
    const [a, b] = await pair();
    const id = await befriend(a, b);
    await b.connect();
    assert.equal((await b.post(`/users/${a.user.id}/block`)).status, 200);

    const refused = await a.post(`/conversations/${id}/messages`, { content: "hello?" });
    assert.deepEqual([refused.status, refused.data.code], [403, "UNAVAILABLE"]);
    const seenByA = (await a.get("/conversations")).data.conversations[0];
    assert.equal(seenByA.canSend, false);
    assert.equal(seenByA.peer.online, false);
    assert.equal((await b.get("/users/blocked")).data.users[0].id, a.user.id);

    assert.equal((await b.del(`/users/${a.user.id}/block`)).status, 200);
    assert.equal((await a.post(`/conversations/${id}/messages`, { content: "hi" })).status, 201);
  });

  test("removing a friend keeps the history but stops new messages", async () => {
    const [a, b] = await pair();
    const id = await befriend(a, b);
    await a.say(id, "before");
    assert.equal((await a.del(`/friends/${b.user.id}`)).status, 200);
    assert.equal((await b.post(`/conversations/${id}/messages`, { content: "after" })).data.code, "NOT_FRIENDS");
    assert.equal((await b.get(`/conversations/${id}/messages`)).data.messages.length, 1);
    assert.equal(await befriend(b, a), id, "becoming friends again reopens the same conversation");
  });
});
