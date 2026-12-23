import http from "node:http";
import { enableCompileCache } from "node:module";
import mongoose from "mongoose";
import { io as connect } from "socket.io-client";

enableCompileCache(); // the suites load the same packages in parallel processes

export const ORIGIN = "http://localhost:5173";

/** Starts the real app on a free port with a throwaway database. */
export async function startTestServer({ name, rateLimits = false, env = {} } = {}) {
  Object.assign(process.env, {
    NODE_ENV: "test",
    JWT_SECRET: "test-secret-for-integration-tests",
    CLIENT_ORIGIN: ORIGIN,
    PRESENCE_GRACE_MS: "50",
    CALL_GRACE_MS: "150",
    MONGO_URL: `${process.env.TEST_MONGO_URL ?? "mongodb://127.0.0.1:27018"}/samar_test_${name}`,
    REDIS_URI: process.env.TEST_REDIS_URI ?? "redis://127.0.0.1:6379/1",
    SMTP_URL: "",
    MAIL_FROM: "",
    ...env,
  });

  const { default: connectDB } = await import("../utils/db.js");
  const { createApp } = await import("../app.js");
  const { attachRealtime } = await import("../realtime/socket.js");
  const { presence } = await import("../services/presence.js");

  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.syncIndexes()));
  await presence.start();

  const server = http.createServer(createApp({ rateLimits }));
  const io = attachRealtime(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];

  return {
    url,
    client: () => new Client(url, sockets),
    async stop() {
      sockets.forEach((socket) => socket.disconnect());
      await io.close();
      await presence.stop();
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    },
  };
}

let counter = 0;

/** A signed-in browser, reduced to what the tests need: a cookie, fetch and a socket. */
export class Client {
  constructor(url, sockets) {
    this.url = url;
    this.sockets = sockets;
    this.cookie = "";
  }

  async request(method, path, body, headers = {}) {
    const isForm = body instanceof FormData;
    const res = await fetch(`${this.url}/api${path}`, {
      method,
      headers: {
        origin: ORIGIN,
        ...(this.cookie && { cookie: this.cookie }),
        ...(body && !isForm && { "content-type": "application/json" }),
        ...headers,
      },
      body: isForm ? body : body && JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie?.startsWith("jwt=")) this.cookie = setCookie.split(";")[0];
    const type = res.headers.get("content-type") ?? "";
    const data = type.includes("json") ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, data, headers: res.headers };
  }

  get = (path, headers) => this.request("GET", path, undefined, headers);
  post = (path, body, headers) => this.request("POST", path, body, headers);
  patch = (path, body) => this.request("PATCH", path, body);
  put = (path, body) => this.request("PUT", path, body);
  del = (path, body) => this.request("DELETE", path, body);

  async register(username = `user${++counter}`, fullName = `User ${username}`) {
    this.credentials = { identifier: `${username}@example.com`, password: "correct-horse" };
    const { status, data } = await this.post("/auth/register", {
      fullName,
      username,
      email: this.credentials.identifier,
      password: this.credentials.password,
    });
    if (status !== 201) throw new Error(`register failed: ${status} ${JSON.stringify(data)}`);
    this.user = data.user;
    return this;
  }

  /** With a ticket the browser sends no cookie, as when live events come from another domain. */
  async connect({ origin = ORIGIN, ticket, cookie = ticket === undefined ? this.cookie : "" } = {}) {
    const socket = connect(this.url, {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      auth: { ticket },
      extraHeaders: { cookie, origin },
    });
    this.sockets.push(socket);
    await new Promise((resolve, reject) => {
      socket.once("ready", resolve);
      socket.once("connect_error", reject);
    });
    this.socket = socket;
    return socket;
  }

  /** Sends a live event and resolves with the server's answer. */
  emit(event, payload) {
    return this.socket.timeout(5000).emitWithAck(event, payload);
  }

  /** Resolves with the next matching event, or fails after five seconds, enough for a busy machine. */
  next(event, match = () => true) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.socket.off(event, handler);
        reject(new Error(`no "${event}" within 5s`));
      }, 5000);
      const handler = (payload) => {
        if (!match(payload)) return;
        clearTimeout(timer);
        this.socket.off(event, handler);
        resolve(payload);
      };
      this.socket.on(event, handler);
    });
  }

  /** Resolves true when the event does not arrive in a short window. */
  silent(event, ms = 150) {
    return new Promise((resolve) => {
      const handler = () => {
        clearTimeout(timer);
        resolve(false);
      };
      const timer = setTimeout(() => {
        this.socket.off(event, handler);
        resolve(true);
      }, ms);
      this.socket.once(event, handler);
    });
  }

  async say(conversationId, content, extra = {}) {
    const { status, data } = await this.post(`/conversations/${conversationId}/messages`, { content, ...extra });
    if (status !== 201) throw new Error(`send failed: ${status} ${JSON.stringify(data)}`);
    return data.message;
  }
}

export async function befriend(a, b) {
  const sent = await a.post("/friends/requests", { connectCode: b.user.connectCode });
  const accepted = await b.post(`/friends/requests/${sent.data.request.id}/accept`);
  return accepted.data.conversation.id;
}

export async function createGroup(owner, members, name = "Friday night") {
  const { data } = await owner.post("/conversations/groups", { name, memberIds: members.map((m) => m.user.id) });
  return data.conversation.id;
}
