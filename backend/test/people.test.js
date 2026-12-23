import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { befriend, startTestServer } from "./helpers.js";

describe("people", () => {
  let server;
  before(async () => (server = await startTestServer({ name: "people" })));
  after(() => server.stop());

  const pair = async () => [await server.client().register(), await server.client().register()];
  const find = (client, username) => client.get(`/friends/find?username=${encodeURIComponent(username)}`);

  test("a friend is found by username, with or without @ and in any case, then asked", async () => {
    const [a, b] = await pair();
    for (const spelling of [b.user.username, `@${b.user.username}`, ` ${b.user.username.toUpperCase()} `]) {
      const { status, data } = await find(a, spelling);
      assert.equal(status, 200, spelling);
      assert.deepEqual([data.user.id, data.relation], [b.user.id, "none"]);
      assert.deepEqual(Object.keys(data.user).sort(), ["avatar", "bio", "fullName", "id", "username"], "nothing private");
    }
    assert.equal((await a.post("/friends/requests", { username: b.user.username })).status, 201);
    assert.equal((await find(a, b.user.username)).data.relation, "sent");
    assert.equal((await find(b, a.user.username)).data.relation, "received");
    assert.equal((await b.post("/friends/requests", { username: a.user.username })).data.status, "accepted");
    assert.equal((await find(a, b.user.username)).data.relation, "friend");
    assert.equal((await find(a, a.user.username)).data.relation, "self");
  });

  test("only a whole username finds someone, and never a query", async () => {
    const [a, b] = await pair();
    assert.equal((await find(a, b.user.username.slice(0, -1))).data.code, "USERNAME_NOT_FOUND");
    assert.equal((await a.get("/friends/find?username[$ne]=x")).status, 400);
    assert.equal((await a.post("/friends/requests", { username: { $gt: "" } })).status, 400);
    assert.equal((await a.post("/friends/requests", {})).status, 400);
    assert.equal((await find(a, ".*")).status, 404);
  });

  test("whoever does not want to be found by username looks like nobody, and so does a blocker", async () => {
    const [a, b] = await pair();
    await b.patch("/users/me", { privacy: { findable: false } });
    const hidden = await find(a, b.user.username);
    assert.deepEqual(hidden.data, (await find(a, "nobody_here")).data);
    assert.equal((await a.post("/friends/requests", { username: b.user.username })).status, 404);
    assert.equal((await a.get(`/friends/find?connectCode=${b.user.connectCode}`)).status, 200, "the Connect ID still works");

    await b.patch("/users/me", { privacy: { findable: true } });
    await b.post(`/users/${a.user.id}/block`);
    assert.equal((await find(a, b.user.username)).data.code, "USERNAME_NOT_FOUND");
  });

  test("a username can change, but not to one that is taken", async () => {
    const [a, b] = await pair();
    const taken = await a.patch("/users/me", { username: b.user.username.toUpperCase() });
    assert.deepEqual([taken.status, taken.data.code], [409, "USERNAME_TAKEN"]);
    assert.equal((await a.patch("/users/me", { username: "a b" })).status, 400);
    assert.equal((await a.patch("/users/me", { username: "New_Name" })).data.user.username, "new_name");
    assert.equal((await find(b, "new_name")).data.user.id, a.user.id);
    assert.equal((await find(b, a.user.username)).status, 404, "the old name is free");
  });

  test("a friend can be passed on in a chat, and nobody else can", async () => {
    const [a, b] = await pair();
    const [c, stranger] = await pair();
    const chat = await befriend(a, b);
    await befriend(a, c);
    const { message } = (await a.post(`/conversations/${chat}/messages`, { contactId: c.user.id })).data;
    assert.equal(message.contact.username, c.user.username);
    const { messages } = (await b.get(`/conversations/${chat}/messages`)).data;
    assert.equal(messages.at(-1).contact.id, c.user.id);
    assert.equal((await b.post("/friends/requests", { username: messages.at(-1).contact.username })).status, 201);

    const refused = await a.post(`/conversations/${chat}/messages`, { contactId: stranger.user.id });
    assert.deepEqual([refused.status, refused.data.code], [403, "NOT_FRIENDS"]);
    assert.equal((await b.post(`/messages/${message.id}/forward`, { conversationIds: [chat] })).data.code, "NOT_FRIENDS");
    await c.patch("/users/me", { privacy: { findable: false } });
    const hidden = await a.post(`/conversations/${chat}/messages`, { contactId: c.user.id });
    assert.equal(hidden.data.code, "CONTACT_PRIVATE");
    assert.equal((await a.del(`/messages/${message.id}?scope=everyone`)).status, 200);
    assert.equal((await b.get(`/conversations/${chat}/messages`)).data.messages.at(-1).contact, null);
  });
});
