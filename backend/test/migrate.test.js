import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { startTestServer } from "./helpers.js";

describe("migrate", () => {
  let server;
  before(async () => (server = await startTestServer({ name: "migrate" })));
  after(() => server.stop());

  test("a YoyaChat database keeps working: accounts, friends, history and unread counts", async () => {
    const { runMigrations } = await import("../utils/migrate.js");
    const { default: Conversation } = await import("../models/Conversation.js");
    const db = mongoose.connection.db;
    const copies = () => db.listCollections({ name: /^yoyachat_/ }, { nameOnly: true }).toArray();
    await runMigrations();
    assert.deepEqual(await copies(), [], "a new database has nothing to keep");
    const id = () => new mongoose.Types.ObjectId();
    const [john, bob] = [id(), id()];
    const password = await bcrypt.hash("password", 4);
    await db.collection("users").insertMany([
      { _id: john, fullName: "John", username: "john", email: "test@test.com", connectCode: "111111", password, avatar: "https://api.dicebear.com/9.x/micah/svg?seed=1" },
      { _id: bob, fullName: "Bob", username: "bob", email: "test2@test.com", connectCode: "222222", password },
    ]);
    await db.collection("friendships").insertOne({ requester: john, recipient: bob, createdAt: new Date() });
    const conversation = id();
    const at = (n) => new Date(Date.UTC(2026, 0, 1, 20, n));
    await db.collection("conversations").createIndex({ "participants.0": 1, "participants.1": 1 }, { unique: true });
    await db.collection("conversations").insertOne({
      _id: conversation, participants: [john, bob], unreadCounts: { [john]: 2, [bob]: 0 }, createdAt: at(0), updatedAt: at(9),
    });
    await db.collection("messages").insertMany([1, 2, 3, 4].map((n) => ({
      conversation, sender: n % 2 ? john : bob, content: `old ${n}`, read: false, createdAt: at(n), updatedAt: at(n),
    })));

    const original = (name) => db.collection(name).find().toArray();
    const before = [await original("conversations"), await original("friendships")];
    await runMigrations();
    await runMigrations(); // running twice changes nothing
    // What the migration changes is kept as it was, so the old version can be brought back.
    assert.deepEqual([await original("yoyachat_conversations"), await original("yoyachat_friendships")], before);

    const j = server.client();
    assert.equal((await j.post("/auth/login", { identifier: "test@test.com", password: "password" })).status, 200);
    const [chat] = (await j.get("/conversations")).data.conversations;
    assert.deepEqual([chat.peer.username, chat.unread, chat.canSend, chat.lastMessage.content], ["bob", 2, true, "old 4"]);
    assert.equal((await j.get(`/conversations/${chat.id}/messages`)).data.messages.length, 4);

    // The old index allowed one conversation per first two people, which would break groups.
    const make = () => Conversation.create({ type: "group", name: "g", members: [{ user: john }, { user: bob }] });
    await make();
    await make();
  });
});
