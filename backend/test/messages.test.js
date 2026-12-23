import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { befriend, createGroup, startTestServer } from "./helpers.js";

describe("messages", () => {
  let server, a, b, outsider, chat;
  before(async () => {
    server = await startTestServer({ name: "messages" });
    [a, b, outsider] = await Promise.all(["amal", "basel", "outsider"].map((n) => server.client().register(n)));
    chat = await befriend(a, b);
    await Promise.all([a, b, outsider].map((c) => c.connect()));
  });
  after(() => server.stop());

  test("an outsider can do nothing with a conversation id", async () => {
    const message = await a.say(chat, "private");
    const attempts = await Promise.all([
      outsider.get(`/conversations/${chat}/messages`),
      outsider.post(`/conversations/${chat}/messages`, { content: "let me in" }),
      outsider.patch(`/conversations/${chat}/settings`, { muted: true }),
      outsider.get(`/conversations/${chat}/media?kind=image`),
      outsider.get(`/conversations/${chat}/pins`),
      outsider.put(`/conversations/${chat}/pins/${message.id}`),
      outsider.patch(`/messages/${message.id}`, { content: "changed" }),
      outsider.put(`/messages/${message.id}/reaction`, { emoji: "👍" }),
      outsider.del(`/messages/${message.id}?scope=me`),
      outsider.del(`/messages/${message.id}?scope=everyone`),
    ]);
    assert.deepEqual(attempts.map((r) => r.status), attempts.map(() => 404));
    assert.equal((await outsider.get("/search?q=private")).data.messages.length, 0);
  });

  test("a malformed id is a 404, not a crash", async () => {
    assert.equal((await a.get("/conversations/not-an-id/messages")).status, 404);
  });

  test("sending delivers in real time to both sides and nobody else", async () => {
    const quiet = outsider.silent("message:new");
    const [toB, toA] = [b.next("message:new"), a.next("message:new")];
    const sent = await a.say(chat, "  مساء الخير  ");
    assert.equal(sent.content, "مساء الخير");
    assert.equal((await toB).message.id, sent.id);
    assert.equal((await toA).message.id, sent.id);
    assert.equal(await quiet, true);
  });

  test("retrying with the same clientId sends once", async () => {
    const clientId = "retry-0001-abcd";
    const [one, two] = await Promise.all([a.say(chat, "once", { clientId }), a.say(chat, "once", { clientId })]);
    assert.equal(one.id, two.id);
  });

  test("empty and oversized messages are refused", async () => {
    assert.equal((await a.post(`/conversations/${chat}/messages`, { content: "   " })).status, 400);
    assert.equal((await a.post(`/conversations/${chat}/messages`, { content: "x".repeat(4001) })).status, 400);
  });

  test("replies quote the original and lose the quote when it is deleted", async () => {
    const original = await a.say(chat, "original words");
    const reply = await b.say(chat, "reply", { replyTo: original.id });
    assert.equal(reply.replyTo.content, "original words");
    await a.del(`/messages/${original.id}?scope=everyone`);
    const { data } = await b.get(`/conversations/${chat}/messages`);
    const quoted = data.messages.find((m) => m.id === reply.id).replyTo;
    assert.deepEqual([quoted.deleted, quoted.content], [true, ""]);
  });

  test("a reply cannot quote a message from another conversation", async () => {
    const elsewhere = await befriend(a, outsider);
    const secret = await a.say(elsewhere, "for outsider only");
    assert.equal((await b.post(`/conversations/${chat}/messages`, { content: "?", replyTo: secret.id })).status, 404);
  });

  test("only the author edits, and everyone sees the change", async () => {
    const message = await a.say(chat, "teh");
    assert.equal((await b.patch(`/messages/${message.id}`, { content: "mine now" })).status, 403);
    const seen = b.next("message:updated");
    await a.patch(`/messages/${message.id}`, { content: "the" });
    const { message: updated } = await seen;
    assert.equal(updated.content, "the");
    assert.ok(updated.editedAt);
  });

  test("one reaction per person, replaceable and removable", async () => {
    const message = await a.say(chat, "react to me");
    await b.put(`/messages/${message.id}/reaction`, { emoji: "👍" });
    await b.put(`/messages/${message.id}/reaction`, { emoji: "❤️" });
    const both = await a.put(`/messages/${message.id}/reaction`, { emoji: "❤️" });
    assert.deepEqual(both.data.message.reactions, [{ emoji: "❤️", userIds: [b.user.id, a.user.id] }]);
    const removed = await b.del(`/messages/${message.id}/reaction`);
    assert.deepEqual(removed.data.message.reactions, [{ emoji: "❤️", userIds: [a.user.id] }]);
    assert.equal((await b.put(`/messages/${message.id}/reaction`, { emoji: "<b>hi</b>" })).status, 400);
  });

  test("deleting for me hides it only for me; for everyone removes the text", async () => {
    const message = await a.say(chat, "regret");
    assert.equal((await b.del(`/messages/${message.id}?scope=everyone`)).status, 403);
    await b.del(`/messages/${message.id}?scope=me`);
    const ids = async (c) => (await c.get(`/conversations/${chat}/messages`)).data.messages.map((m) => m.id);
    assert.equal((await ids(b)).includes(message.id), false);
    assert.equal((await ids(a)).includes(message.id), true);
    const quiet = b.silent("message:updated");
    const seen = a.next("message:updated");
    await a.del(`/messages/${message.id}?scope=everyone`);
    const { message: gone } = await seen;
    assert.equal(await quiet, true, "whoever hid the message hears nothing more about it");
    assert.deepEqual([gone.content, Boolean(gone.deletedAt)], ["", true]);
  });

  test("the list preview skips messages I deleted for myself", async () => {
    await a.say(chat, "stays");
    const last = await a.say(chat, "goes");
    await a.del(`/messages/${last.id}?scope=me`);
    const mine = (await a.get("/conversations")).data.conversations.find((c) => c.id === chat);
    const theirs = (await b.get("/conversations")).data.conversations.find((c) => c.id === chat);
    assert.deepEqual([mine.lastMessage.content, theirs.lastMessage.content], ["stays", "goes"]);
  });

  test("unread counts rise with messages and clear on reading", async () => {
    await b.socket.emitWithAck("conversation:read", { conversationId: chat });
    await Promise.all([1, 2, 3].map((n) => a.say(chat, `burst ${n}`)));
    const unread = async () => (await b.get("/conversations")).data.conversations.find((c) => c.id === chat).unread;
    assert.equal(await unread(), 3);
    const receipt = a.next("conversation:read", (p) => p.userId === b.user.id);
    await b.socket.emitWithAck("conversation:read", { conversationId: chat });
    assert.equal((await receipt).conversationId, chat);
    assert.equal(await unread(), 0);
  });

  test("hiding read marks is mutual", async () => {
    await a.patch("/users/me", { privacy: { readReceipts: false } });
    const quiet = a.silent("conversation:read");
    await a.say(chat, "did you read it?");
    await b.socket.emitWithAck("conversation:read", { conversationId: chat });
    assert.equal(await quiet, true);
    const conversation = (await a.get("/conversations")).data.conversations.find((c) => c.id === chat);
    assert.equal(conversation.members.find((m) => m.user.id === b.user.id).readAt, null);
    await a.patch("/users/me", { privacy: { readReceipts: true } });
  });

  test("typing reaches only the people in that conversation", async () => {
    const quiet = outsider.silent("typing");
    const seen = b.next("typing");
    a.socket.emit("typing", { conversationId: chat, typing: true });
    assert.deepEqual(await seen, { conversationId: chat, userId: a.user.id, typing: true });
    assert.equal(await quiet, true);
    const refused = b.silent("typing");
    outsider.socket.emit("typing", { conversationId: chat, typing: true });
    assert.equal(await refused, true, "an outsider cannot fake typing");
  });

  test("malformed socket events do not take the server down", async () => {
    for (const bad of [undefined, null, 5, {}, { conversationId: { $gt: "" } }]) a.socket.emit("typing", bad);
    a.socket.emit("conversation:read");
    await a.say(chat, "still alive");
  });

  test("history pages have no gaps or repeats, and can reach back to a message", async () => {
    const [x, y] = [await server.client().register(), await server.client().register()];
    const id = await befriend(x, y);
    const sent = [];
    for (let i = 0; i < 65; i++) sent.push(await x.say(id, `m${i}`));
    const seen = [];
    let cursor = null;
    do {
      const { data } = await y.get(`/conversations/${id}/messages${cursor ? `?cursor=${cursor}` : ""}`);
      seen.unshift(...data.messages.map((m) => m.content));
      cursor = data.nextCursor;
    } while (cursor);
    assert.deepEqual(seen, sent.map((m) => m.content));

    const first = (await y.get(`/conversations/${id}/messages`)).data;
    const reach = (await y.get(`/conversations/${id}/messages?cursor=${first.nextCursor}&through=${sent[5].id}`)).data;
    assert.ok(reach.messages.some((m) => m.id === sent[5].id));
    assert.equal(reach.messages.at(-1).content, "m34");
  });

  test("pins are shared, and search treats symbols as text", async () => {
    const message = await a.say(chat, "Meet at 7 (sharp) .*");
    const seen = b.next("conversation:pins");
    assert.equal((await a.put(`/conversations/${chat}/pins/${message.id}`)).status, 200);
    assert.equal((await seen).messages[0].id, message.id);
    assert.equal((await b.get(`/conversations/${chat}/pins`)).data.messages.length, 1);
    await b.del(`/conversations/${chat}/pins/${message.id}`);
    assert.equal((await a.get(`/conversations/${chat}/pins`)).data.messages.length, 0);

    const hits = (await b.get(`/search?q=${encodeURIComponent("(SHARP) .*")}`)).data.messages;
    assert.deepEqual(hits.map((m) => m.id), [message.id]);
  });

  test("mute, archive and pin belong to one person", async () => {
    await a.patch(`/conversations/${chat}/settings`, { muted: true, pinned: true });
    const of = async (c) => (await c.get("/conversations")).data.conversations.find((x) => x.id === chat);
    const [mine, theirs] = [await of(a), await of(b)];
    assert.deepEqual([mine.muted, mine.pinned, theirs.muted, theirs.pinned], [true, true, false, false]);
  });

  test("forwarding needs access to both conversations", async () => {
    const group = await createGroup(a, [b]);
    const message = await a.say(chat, "pass it on");
    const ok = await a.post(`/messages/${message.id}/forward`, { conversationIds: [group] });
    assert.equal(ok.status, 201);
    const { data } = await b.get(`/conversations/${group}/messages`);
    assert.deepEqual([data.messages.at(-1).content, data.messages.at(-1).forwarded], ["pass it on", true]);
    assert.equal((await outsider.post(`/messages/${message.id}/forward`, { conversationIds: [group] })).status, 404);
  });
});
