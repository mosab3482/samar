import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import mongoose from "mongoose";
import { befriend, startTestServer } from "./helpers.js";

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

describe("statuses", () => {
  let server, statuses;
  before(async () => {
    server = await startTestServer({ name: "statuses" });
    statuses = await import("../services/statuses.js");
  });
  after(() => server.stop());

  const friends = async () => {
    const [a, b] = [await server.client().register(), await server.client().register()];
    return [a, b, await befriend(a, b)];
  };
  const photo = (bytes = PNG) => {
    const form = new FormData();
    form.append("payload", JSON.stringify({ text: "الغروب من السطح", width: 8, height: 8 }));
    form.append("files", new Blob([bytes]), "roof.png");
    return form;
  };
  const seenBy = async (client) => (await client.get("/statuses")).data.friends.flatMap((friend) => friend.items);

  test("friends see it at once, and nobody else does", async () => {
    const [a, b] = await friends();
    const stranger = await server.client().register();
    await b.connect();
    const told = b.next("sync", ({ topics }) => topics.includes("statuses"));
    const { status } = (await a.post("/statuses", { text: "الليلة على السطح", style: "lamp" })).data;
    await told;
    const [seen] = await seenBy(b);
    assert.deepEqual([seen.id, seen.text, seen.style, seen.seen], [status.id, "الليلة على السطح", "lamp", false]);
    assert.equal((await seenBy(stranger)).length, 0);
    for (const path of [`/statuses/${status.id}/view`, `/statuses/${status.id}/reply`]) {
      assert.equal((await stranger.post(path, { content: "hi" })).status, 404, path);
    }
    assert.equal((await b.get(`/statuses/${status.id}/viewers`)).status, 404, "only the owner sees who looked");
    assert.equal((await b.del(`/statuses/${status.id}`)).status, 404);
  });

  test("a view counts once, and only between people who both show read marks", async () => {
    const [a, b] = await friends();
    const { status } = (await a.post("/statuses", { text: "hello" })).data;
    await b.post(`/statuses/${status.id}/view`);
    await b.post(`/statuses/${status.id}/view`);
    await a.post(`/statuses/${status.id}/view`);
    const mine = async () => (await a.get("/statuses")).data.mine[0].views;
    assert.equal(await mine(), 1);
    assert.equal((await a.get(`/statuses/${status.id}/viewers`)).data.viewers[0].user.id, b.user.id);
    assert.equal((await seenBy(b))[0].seen, true);
    await b.patch("/users/me", { privacy: { readReceipts: false } });
    assert.equal(await mine(), 0);
    assert.equal((await a.get(`/statuses/${status.id}/viewers`)).data.viewers.length, 0);
  });

  test("a photo opens for friends only, and its file goes when it is deleted", async () => {
    const [a, b] = await friends();
    const stranger = await server.client().register();
    const { status } = (await a.post("/statuses", photo())).data;
    const path = `/files/${status.image.id}`;
    assert.equal((await a.get(path)).status, 200);
    assert.equal((await b.get(path)).status, 200);
    assert.equal((await stranger.get(path)).status, 404);
    await a.del(`/statuses/${status.id}`);
    assert.equal((await b.get(path)).status, 404);
    assert.equal(await mongoose.connection.db.collection("files.files").countDocuments({ "metadata.usage": "status" }), 0);
    assert.equal((await a.post("/statuses", photo(Buffer.from("<script>")))).data.code, "NOT_AN_IMAGE");
    assert.equal((await a.post("/statuses", { text: " " })).status, 400);
  });

  test("it can be hidden from one friend, and is hidden after a block", async () => {
    const [a, b] = await friends();
    await a.post("/statuses", { text: "a surprise" });
    const { data } = await a.put("/users/me/status-audience", { hiddenFrom: [b.user.id] });
    assert.deepEqual(data.user.statusHiddenFrom, [b.user.id]);
    assert.equal((await seenBy(b)).length, 0);
    await a.put("/users/me/status-audience", { hiddenFrom: [] });
    assert.equal((await seenBy(b)).length, 1);
    await b.post(`/users/${a.user.id}/block`);
    assert.equal((await seenBy(b)).length, 0);
  });

  test("an answer arrives in the chat with a note of what it was about", async () => {
    const [a, b, chat] = await friends();
    const { status } = (await a.post("/statuses", { text: "من يلعب الليلة؟" })).data;
    const { message } = (await b.post(`/statuses/${status.id}/reply`, { content: "أنا!" })).data;
    assert.equal(message.conversationId, chat);
    assert.deepEqual(message.status, { kind: "text", text: "من يلعب الليلة؟" });
    assert.equal((await a.post(`/statuses/${status.id}/reply`, { content: "me" })).data.code, "SELF");
  });

  test("after a day it is gone, with its photo", async () => {
    const [a, b] = await friends();
    const { status } = (await a.post("/statuses", photo())).data;
    await mongoose.model("Status").updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1) } });
    assert.equal((await seenBy(b)).length, 0);
    assert.equal((await b.get(`/files/${status.image.id}`)).status, 404, "even before the clean-up");
    assert.ok((await statuses.removeExpiredStatuses()) >= 1);
    assert.equal(await mongoose.model("Status").countDocuments(), 0);
    assert.equal(await mongoose.connection.db.collection("files.files").countDocuments(), 0);
  });
});
