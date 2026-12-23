import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, beforeEach, describe, test } from "node:test";
import { befriend, createGroup, startTestServer } from "./helpers.js";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe("calls", () => {
  let server, a, b, chat;
  before(async () => (server = await startTestServer({ name: "calls", env: { RING_MS: "20000" } })));
  after(() => server.stop());
  beforeEach(async () => {
    [a, b] = [await server.client().register(), await server.client().register()];
    chat = await befriend(a, b);
    await a.connect();
    await b.connect();
  });

  const ring = async (kind = "voice") => {
    const incoming = b.next("call:incoming");
    const { ok, callId } = await a.emit("call:start", { conversationId: chat, kind });
    assert.ok(ok);
    assert.equal((await incoming).callId, callId);
    return callId;
  };
  /** Starts a call that gives up soon. The others ring long enough for a slow machine. */
  const shortly = async (begin) => {
    process.env.RING_MS = "300";
    await begin();
    process.env.RING_MS = "20000";
  };
  const answer = async (kind) => {
    const callId = await ring(kind);
    const accepted = a.next("call:accepted");
    assert.ok((await b.emit("call:accept", { callId })).ok);
    await accepted;
    return callId;
  };
  const lastMessage = async (client) => (await client.get("/conversations")).data.conversations.find((c) => c.id === chat);

  test("two friends connect, and the chat remembers the call", async () => {
    const callId = await answer("video");
    const description = { type: "offer", sdp: "v=0" };
    const heard = b.next("call:signal");
    await a.emit("call:signal", { callId, description });
    assert.deepEqual((await heard).description, description);
    const ended = a.next("call:ended");
    await b.emit("call:end", { callId });
    assert.equal((await ended).reason, "ended");
    await pause(50);
    const { lastMessage: last, unread } = await lastMessage(b);
    assert.deepEqual([last.type, last.call.kind, last.call.outcome, last.sender.id], ["call", "video", "answered", a.user.id]);
    assert.equal(unread, 0, "an answered call is not news");
  });

  test("nobody outside the call can answer, listen in or end it", async () => {
    const eve = await server.client().register();
    await eve.connect();
    const quiet = eve.silent("call:incoming");
    const callId = await answer();
    assert.ok(await quiet);
    for (const [event, extra] of [["call:accept"], ["call:end"], ["call:resume"], ["call:signal", { media: { audio: true, video: true } }]]) {
      assert.equal((await eve.emit(event, { callId, ...extra })).code, "NOT_FOUND", event);
    }
    assert.equal((await eve.emit("call:start", { conversationId: chat, kind: "voice" })).code, "NOT_FOUND");
    assert.ok((await a.emit("call:end", { callId })).ok, "the call was still there");
  });

  test("only friends can call, one to one", async () => {
    const group = await createGroup(a, [b]);
    assert.equal((await a.emit("call:start", { conversationId: group, kind: "voice" })).code, "DIRECT_ONLY");
    await b.del(`/friends/${a.user.id}`);
    assert.equal((await a.emit("call:start", { conversationId: chat, kind: "voice" })).code, "NOT_FRIENDS");
    assert.equal((await a.emit("call:start", { conversationId: chat, kind: "party" })).code, "VALIDATION");
  });

  test("unanswered, cancelled and declined calls are told apart", async () => {
    await shortly(ring);
    assert.equal((await a.next("call:ended")).reason, "no-answer");
    await pause(50);
    let row = await lastMessage(b);
    assert.deepEqual([row.lastMessage.call.outcome, row.unread], ["missed", 1]);

    let callId = await ring();
    let ended = b.next("call:ended");
    await a.emit("call:end", { callId });
    assert.equal((await ended).reason, "cancelled");

    callId = await ring();
    ended = a.next("call:ended");
    await b.emit("call:end", { callId });
    assert.equal((await ended).reason, "declined");
    await pause(50);
    row = await lastMessage(b);
    assert.deepEqual([row.lastMessage.call.outcome, row.unread], ["declined", 2]);
  });

  test("the first device to answer takes the call, and the others stop ringing", async () => {
    const phone = server.client();
    phone.cookie = b.cookie;
    await phone.connect();
    const callId = await ring();
    const stopped = phone.next("call:ended");
    await b.emit("call:accept", { callId });
    assert.equal((await stopped).reason, "elsewhere");
    assert.equal((await phone.emit("call:accept", { callId })).code, "NOT_FOUND");
    assert.equal((await phone.emit("call:end", { callId })).code, "NOT_FOUND");
    assert.ok((await a.emit("call:end", { callId })).ok);
  });

  test("someone who is talking is busy, unless they hide their presence", async () => {
    await answer();
    const c = await server.client().register();
    const other = await befriend(c, b);
    await c.connect();
    const busy = c.next("call:ended");
    await c.emit("call:start", { conversationId: other, kind: "voice" });
    assert.equal((await busy).reason, "busy");
    assert.equal((await a.emit("call:start", { conversationId: chat, kind: "voice" })).code, "ALREADY_IN_CALL");
    await b.patch("/users/me", { privacy: { presence: false } });
    const rung = c.next("call:ended");
    await shortly(() => c.emit("call:start", { conversationId: other, kind: "voice" }));
    assert.equal((await rung).reason, "no-answer");
  });

  test("a short loss of connection is forgiven, a long one ends the call", async () => {
    let callId = await answer();
    const grace = process.env.CALL_GRACE_MS;
    process.env.CALL_GRACE_MS = "20000";
    const calm = a.silent("call:ended", 250);
    b.socket.disconnect();
    await b.connect();
    assert.ok((await b.emit("call:resume", { callId })).ok);
    assert.ok(await calm);
    const heard = b.next("call:signal");
    await a.emit("call:signal", { callId, media: { audio: false, video: false } });
    await heard;
    process.env.CALL_GRACE_MS = grace;
    const ended = a.next("call:ended");
    b.socket.disconnect();
    assert.equal((await ended).reason, "lost");
    await b.connect();
    callId = await ring();
    const blocked = a.next("call:ended");
    await b.post(`/users/${a.user.id}/block`);
    assert.equal((await blocked).callId, callId, "blocking hangs up");
  });

  test("the way to reach each other comes with a password that runs out", async () => {
    assert.equal((await server.client().get("/calls/servers")).status, 401);
    process.env.TURN_URLS = "turn:turn.example.com:3478";
    process.env.TURN_SECRET = "shared";
    const [, turn] = (await a.get("/calls/servers")).data.iceServers;
    delete process.env.TURN_URLS;
    delete process.env.TURN_SECRET;
    assert.equal(turn.credential, createHmac("sha1", "shared").update(turn.username).digest("base64"));
    const hours = (Number(turn.username.split(":")[0]) - Date.now() / 1000) / 3600;
    assert.ok(hours > 5 && hours <= 6);
    assert.equal(JSON.stringify(turn).includes("shared"), false);
  });
});
