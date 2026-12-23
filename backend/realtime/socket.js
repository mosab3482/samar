import { parseCookie } from "cookie";
import { Server } from "socket.io";
import { env } from "../config/env.js";
import { originAllowed } from "../middlewares/originGuard.js";
import User from "../models/User.js";
import { loadConversation } from "../services/conversationAccess.js";
import { markRead, memberIds } from "../services/conversations.js";
import { presence } from "../services/presence.js";
import { presenceAudience } from "../services/relationships.js";
import { resolveSession, resolveTicket } from "../services/session.js";
import { readSchema, typingSchema } from "../utils/schemas.js";
import { attachCalls } from "./calls.js";
import { emitTo, setServer, userRoom } from "./hub.js";

const MAX_EVENTS_PER_SECOND = 20;
const MAX_TIMEOUT = 2 ** 31 - 1;

export function attachRealtime(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: env.allowedOrigins, credentials: true },
    // CORS does not cover WebSocket handshakes, so the origin is checked here too.
    allowRequest: (req, callback) => callback(null, originAllowed(req.headers.origin)),
    maxHttpBufferSize: 64 * 1024, // the largest event describes a video call,
  });
  setServer(io);

  const departures = new Map();
  let closing = false;

  io.use(async (socket, next) => {
    try {
      const { auth, headers } = socket.handshake;
      // A ticket counts alone. The API's own domain may still hold a cookie of someone else.
      const session =
        auth.ticket === undefined
          ? await resolveSession(parseCookie(headers.cookie ?? "").jwt)
          : await resolveTicket(auth.ticket);
      if (!session) return next(new Error("UNAUTHORIZED"));
      socket.data.userId = String(session.user._id);
      socket.data.expiresAt = session.expiresAt;
      next();
    } catch (error) {
      console.error("Socket sign-in failed", error);
      next(new Error("SERVER_ERROR"));
    }
  });

  async function announce(userId, online) {
    const user = online
      ? await User.findById(userId).lean()
      : await User.findByIdAndUpdate(userId, { $set: { lastSeenAt: new Date() } }, { returnDocument: "after" }).lean();
    if (!user) return;
    emitTo(await presenceAudience(user), "presence", { userId, online, lastSeenAt: user.lastSeenAt ?? null });
  }

  async function arrive(socket) {
    const { userId } = socket.data;
    clearTimeout(departures.get(userId));
    departures.delete(userId);
    const wasOnline = await presence.isOnline(userId);
    await presence.add(userId, socket.id);
    if (!socket.connected) return presence.remove(userId, socket.id);
    if (!wasOnline) await announce(userId, true);
  }

  async function depart(socket) {
    const { userId } = socket.data;
    await presence.remove(userId, socket.id);
    if (closing || departures.has(userId)) return;
    // A page reload is not a departure, so wait a moment before telling anyone.
    const timer = setTimeout(async () => {
      departures.delete(userId);
      try {
        if (!closing && !(await presence.isOnline(userId))) await announce(userId, false);
      } catch (error) {
        console.error("Could not announce departure", error);
      }
    }, env.presenceGraceMs);
    timer.unref();
    departures.set(userId, timer);
  }

  io.on("connection", async (socket) => {
    const { userId, expiresAt } = socket.data;
    socket.join(userRoom(userId));

    let events = 0;
    const budget = setInterval(() => (events = 0), 1000).unref();
    const expiry = expiresAt
      ? setTimeout(() => socket.disconnect(true), Math.min(expiresAt - Date.now(), MAX_TIMEOUT)).unref()
      : null;

    /** Validates the payload and keeps any failure inside this one event. */
    const on = (event, schema, handler) =>
      socket.on(event, async (payload, ack) => {
        const reply = typeof ack === "function" ? ack : () => {};
        if (++events > MAX_EVENTS_PER_SECOND) return reply({ ok: false, code: "RATE_LIMITED" });
        const parsed = schema.safeParse(payload);
        if (!parsed.success) return reply({ ok: false, code: "VALIDATION" });
        try {
          const result = await handler(parsed.data);
          reply({ ok: true, ...result });
        } catch (error) {
          if (!error.code) console.error(`Socket event ${event}`, error);
          reply({ ok: false, code: error.code ?? "SERVER_ERROR" });
        }
      });

    on("typing", typingSchema, async ({ conversationId, typing }) => {
      const conversation = await loadConversation(userId, conversationId);
      const others = memberIds(conversation).filter((id) => id !== userId);
      emitTo(others, "typing", { conversationId, userId, typing });
    });

    on("conversation:read", readSchema, async ({ conversationId }) => {
      const [viewer, conversation] = await Promise.all([
        User.findById(userId).select("privacy").lean(),
        loadConversation(userId, conversationId),
      ]);
      await markRead(viewer, conversation);
    });

    attachCalls(socket, on);

    socket.on("disconnect", () => {
      clearInterval(budget);
      clearTimeout(expiry);
      depart(socket).catch((error) => console.error("Could not record departure", error));
    });

    try {
      await arrive(socket);
      socket.emit("ready");
    } catch (error) {
      console.error("Socket setup failed", error);
      socket.disconnect(true);
    }
  });

  const close = io.close.bind(io);
  io.close = async () => {
    closing = true;
    departures.forEach(clearTimeout);
    await close();
  };
  return io;
}
