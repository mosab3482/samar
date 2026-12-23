import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import mongoose from "mongoose";
import { startTestServer } from "./helpers.js";

describe("demo", () => {
  let server, demo, User;

  before(async () => {
    server = await startTestServer({ name: "demo", env: { DEMO_MODE: "true", DEMO_PACE_MS: "10" } });
    demo = await import("../services/demo.js");
    User = mongoose.model("User");
  });
  after(async () => {
    delete process.env.DEMO_MODE;
    await server.stop();
  });

  const visitor = async (lang = "ar") => {
    const client = server.client();
    const { status, data } = await client.post("/auth/demo", { lang });
    assert.equal(status, 201);
    client.user = data.user;
    return client;
  };

  test("is refused when it is switched off", async () => {
    process.env.DEMO_MODE = "false";
    assert.equal((await server.client().get("/auth/options")).data.demo, false);
    assert.equal((await server.client().post("/auth/demo", {})).status, 404);
    process.env.DEMO_MODE = "true";
    assert.equal((await server.client().get("/auth/options")).data.demo, true);
  });

  test("does not hand the call relay to visitors who never signed up", async () => {
    const guest = await visitor();
    process.env.TURN_URLS = "turn:turn.example.com:3478";
    process.env.TURN_SECRET = "shared";
    const { data } = await guest.get("/calls/servers");
    delete process.env.TURN_URLS;
    delete process.env.TURN_SECRET;
    assert.equal(JSON.stringify(data).includes("turn:"), false);
  });

  test("gives each visitor conversations, a request and friends who are online", async () => {
    const guest = await visitor("en");
    assert.equal(guest.user.fullName, "Guest");
    assert.ok(Date.parse(guest.user.demoEndsAt) > Date.now());
    const { data } = await guest.get("/conversations");
    assert.equal(data.conversations.filter((c) => c.type === "group").length, 1);
    assert.ok(data.conversations.some((c) => c.unread > 0));
    const friends = (await guest.get("/friends")).data;
    assert.equal(friends.incoming.length, 1);
    assert.ok(friends.friends.length >= 3 && friends.friends.every((friend) => friend.online));
  });

  test("a friend reads the message, types and answers", async () => {
    const guest = await visitor();
    await guest.connect();
    const { data } = await guest.get("/conversations");
    const chat = data.conversations.find((c) => c.type === "direct" && c.lastMessage);
    const inChat = (event) => event.conversationId === chat.id;
    const expected = [
      guest.next("conversation:read", (e) => inChat(e) && e.userId === chat.peer.id),
      guest.next("typing", (e) => inChat(e) && e.typing),
      guest.next("message:new", ({ message }) => inChat(message) && message.sender.id === chat.peer.id),
    ];
    await guest.say(chat.id, "مرحبا");
    const [, , answered] = await Promise.all(expected);
    assert.ok(answered.message.content);
  });

  test("nobody in a demo can meet a real person or another visitor", async () => {
    const [one, two, real] = [await visitor(), await visitor(), await server.client().register("realperson")];
    for (const [from, to] of [[one, real], [real, one], [one, two]]) {
      const { status, data } = await from.post("/friends/requests", { connectCode: to.user.connectCode });
      assert.equal(status, 404);
      assert.equal(data.code, "CODE_NOT_FOUND");
    }
  });

  test("demo accounts have no password to sign in with", async () => {
    const guest = await visitor();
    for (const password of ["!", "samar-demo"]) {
      const { status } = await server.client().post("/auth/login", { identifier: guest.user.username, password });
      assert.equal(status, 401);
    }
  });

  test("visitors have a small space for files", async () => {
    const guest = await visitor();
    const { data } = await guest.get("/conversations");
    const send = () => {
      const form = new FormData();
      form.append("payload", JSON.stringify({ content: "" }));
      form.append("files", new Blob([Buffer.alloc(9 * 1024 * 1024, 1)]), "big.bin");
      return guest.post(`/conversations/${data.conversations[0].id}/messages`, form);
    };
    assert.equal((await send()).status, 201);
    assert.equal((await send()).status, 201);
    const third = await send();
    assert.equal(third.status, 413);
    assert.equal(third.data.code, "STORAGE_FULL");

    const picture = new FormData();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(3 * 1024 * 1024)]);
    picture.append("avatar", new Blob([png]), "me.png");
    assert.equal((await guest.put("/users/me/avatar", picture)).data.code, "STORAGE_FULL", "pictures count too");
  });

  test("everything is erased when a demo ends, and real data stays", async () => {
    const real = await server.client().register("stays");
    const guest = await visitor();
    await User.updateMany({ "demo.expiresAt": { $exists: true } }, { $set: { "demo.expiresAt": new Date(0) } });
    assert.ok((await demo.removeExpiredSandboxes()) >= 5);
    const { db } = mongoose.connection;
    for (const name of ["conversations", "messages", "friendships", "files.files", "files.chunks"]) {
      assert.equal(await db.collection(name).countDocuments(), 0, name);
    }
    assert.equal((await guest.get("/auth/me")).status, 401);
    assert.equal((await real.get("/auth/me")).status, 200);
  });

  test("nothing written while a demo is being erased stays behind", async () => {
    const guest = await visitor();
    const { data } = await guest.get("/conversations");
    const chat = data.conversations.find((conversation) => conversation.type === "direct").id;
    await User.updateMany({ "demo.expiresAt": { $exists: true } }, { $set: { "demo.expiresAt": new Date(0) } });
    const writing = Array.from({ length: 30 }, (_, i) => guest.post(`/conversations/${chat}/messages`, { content: `line ${i}` }));
    await demo.removeExpiredSandboxes();
    await Promise.all(writing);
    assert.equal(await mongoose.connection.db.collection("messages").countDocuments(), 0);
  });
});
