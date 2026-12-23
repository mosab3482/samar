import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { befriend, startTestServer } from "./helpers.js";

describe("files", () => {
  let server, a, b, outsider, chat;
  before(async () => {
    server = await startTestServer({ name: "files" });
    [a, b, outsider] = await Promise.all(["fa", "fb", "fc"].map((n) => server.client().register(n + "x")));
    chat = await befriend(a, b);
  });
  after(() => server.stop());

  const PNG = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );

  const form = (files, payload = {}) => {
    const data = new FormData();
    data.append("payload", JSON.stringify(payload));
    for (const [name, bytes, type] of files) data.append("files", new Blob([bytes], { type }), name);
    return data;
  };

  test("a photo with an Arabic name reaches the friend and nobody else", async () => {
    const { status, data } = await a.post(`/conversations/${chat}/messages`, form([["صورة.png", PNG, "image/png"]], {
      content: "caption", files: [{ width: 1, height: 1 }],
    }));
    assert.equal(status, 201);
    const [photo] = data.message.attachments;
    assert.deepEqual([photo.kind, photo.name, photo.mime, photo.width], ["image", "صورة.png", "image/png", 1]);

    const seen = await b.get(`/files/${photo.id}`);
    assert.equal(seen.status, 200);
    assert.deepEqual(seen.data, PNG);
    assert.equal((await outsider.get(`/files/${photo.id}`)).status, 404);
    assert.equal((await server.client().get(`/files/${photo.id}`)).status, 401);
  });

  test("a page dressed up as a picture is downloaded, never shown", async () => {
    const html = Buffer.from("<script>alert(1)</script>");
    const { data } = await a.post(`/conversations/${chat}/messages`, form([["cute.png", html, "image/png"]]));
    const [file] = data.message.attachments;
    assert.deepEqual([file.kind, file.mime], ["file", "application/octet-stream"]);
    const { headers } = await b.get(`/files/${file.id}`);
    assert.match(headers.get("content-disposition"), /^attachment/);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
  });

  test("audio can be read in ranges, so players can seek", async () => {
    const ogg = Buffer.concat([Buffer.from("OggS"), Buffer.alloc(96, 7)]);
    const { data } = await a.post(`/conversations/${chat}/messages`, form([["voice.ogg", ogg, "audio/ogg"]], {
      files: [{ voice: true, duration: 3.2, waveform: [1, 50, 100] }],
    }));
    const [voice] = data.message.attachments;
    assert.deepEqual([voice.kind, voice.duration, voice.waveform], ["voice", 3.2, [1, 50, 100]]);
    const part = await b.get(`/files/${voice.id}`, { range: "bytes=4-9" });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-range"), "bytes 4-9/100");
    assert.equal(part.data.length, 6);
    assert.equal((await b.get(`/files/${voice.id}`, { range: "bytes=500-" })).status, 416);
  });

  test("deleting for everyone deletes the file, unless it was forwarded", async () => {
    const send = async () => (await a.post(`/conversations/${chat}/messages`, form([["p.png", PNG, "image/png"]]))).data.message;
    const [plain, forwarded] = [await send(), await send()];
    await a.del(`/messages/${plain.id}?scope=everyone`);
    assert.equal((await b.get(`/files/${plain.attachments[0].id}`)).status, 404);

    const other = await befriend(a, outsider);
    await a.post(`/messages/${forwarded.id}/forward`, { conversationIds: [other] });
    await a.del(`/messages/${forwarded.id}?scope=everyone`);
    assert.equal((await outsider.get(`/files/${forwarded.attachments[0].id}`)).status, 200);
    assert.equal((await b.get(`/files/${forwarded.attachments[0].id}`)).status, 404);
  });

  test("files over the limit are refused with a clear code", async () => {
    const big = Buffer.alloc(10 * 1024 * 1024 + 1);
    const { status, data } = await a.post(`/conversations/${chat}/messages`, form([["big.bin", big, "application/zip"]]));
    assert.deepEqual([status, data.code], [413, "FILE_TOO_LARGE"]);
  });

  test("a profile picture must be an image and is visible to signed-in people", async () => {
    const upload = (bytes) => {
      const data = new FormData();
      data.append("avatar", new Blob([bytes], { type: "image/png" }), "me.png");
      return a.put("/users/me/avatar", data);
    };
    assert.equal((await upload(Buffer.from("nope"))).data.code, "NOT_AN_IMAGE");
    const { data } = await upload(PNG);
    assert.match(data.user.avatar, /^\/api\/files\//);
    assert.equal((await outsider.get(data.user.avatar.replace("/api", ""))).status, 200);
  });
});
