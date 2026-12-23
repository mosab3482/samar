import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { befriend, createGroup, startTestServer } from "./helpers.js";

describe("groups", () => {
  let server, owner, member, newcomer, stranger, group;
  before(async () => {
    server = await startTestServer({ name: "groups" });
    [owner, member, newcomer, stranger] = await Promise.all(
      ["owner", "member", "newcomer", "stranger"].map((n) => server.client().register(n)),
    );
    await befriend(owner, member);
    await befriend(owner, newcomer);
    await Promise.all([owner, member, newcomer].map((c) => c.connect()));
    group = await createGroup(owner, [member]);
  });
  after(() => server.stop());

  const find = async (c, id = group) => (await c.get("/conversations")).data.conversations.find((x) => x.id === id);

  test("two groups may share the same people", async () => {
    assert.notEqual(await createGroup(owner, [member], "Second"), group);
  });

  test("only friends can be added", async () => {
    const { status, data } = await owner.post("/conversations/groups", { name: "Nope", memberIds: [stranger.user.id] });
    assert.deepEqual([status, data.code], [403, "NOT_FRIENDS"]);
  });

  test("only admins manage the group", async () => {
    const attempts = await Promise.all([
      member.patch(`/conversations/${group}`, { name: "Taken over" }),
      member.post(`/conversations/${group}/members`, { memberIds: [owner.user.id] }),
      member.del(`/conversations/${group}/members/${owner.user.id}`),
      member.patch(`/conversations/${group}/members/${member.user.id}`, { role: "admin" }),
    ]);
    assert.deepEqual(attempts.map((r) => r.status), [403, 403, 403, 403]);
  });

  test("someone new sees messages from the moment they joined", async () => {
    await owner.say(group, "before you came");
    const invited = newcomer.next("conversation:upsert", (p) => p.conversation.id === group);
    await owner.post(`/conversations/${group}/members`, { memberIds: [newcomer.user.id] });
    await invited;
    await owner.say(group, "welcome");
    const { data } = await newcomer.get(`/conversations/${group}/messages`);
    const texts = data.messages.filter((m) => m.type !== "system").map((m) => m.content);
    assert.deepEqual(texts, ["welcome"]);
    assert.equal((await newcomer.get("/search?q=before")).data.messages.length, 0);
  });

  test("removing someone cuts access at once", async () => {
    const told = newcomer.next("conversation:removed");
    await owner.del(`/conversations/${group}/members/${newcomer.user.id}`);
    assert.equal((await told).conversationId, group);
    const quiet = newcomer.silent("message:new");
    await owner.say(group, "just us now");
    assert.equal(await quiet, true);
    assert.equal((await newcomer.get(`/conversations/${group}/messages`)).status, 404);
  });

  test("an admin can remove someone else's message", async () => {
    const message = await member.say(group, "oops");
    assert.equal((await owner.del(`/messages/${message.id}?scope=everyone`)).status, 200);
  });

  test("when the last admin leaves, someone else becomes admin", async () => {
    const id = await createGroup(owner, [member, newcomer], "Handover");
    assert.equal((await owner.post(`/conversations/${id}/leave`)).status, 200);
    const left = await find(member, id);
    assert.equal(left.members.length, 2);
    assert.equal(left.members.filter((m) => m.role === "admin").length, 1);
    assert.equal(await find(owner, id), undefined);
  });

  test("a direct chat cannot be managed like a group", async () => {
    const direct = (await owner.get("/conversations")).data.conversations.find((c) => c.type === "direct");
    assert.equal((await owner.post(`/conversations/${direct.id}/leave`)).status, 400);
    assert.equal((await owner.post(`/conversations/${direct.id}/members`, { memberIds: [newcomer.user.id] })).status, 400);
  });
});
