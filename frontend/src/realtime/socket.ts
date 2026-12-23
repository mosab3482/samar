import { io, type Socket } from "socket.io-client";
import { API_ORIGIN, CodedError } from "../lib/api";

let socket: Socket | null = null;

export function openSocket(): Socket {
  socket?.disconnect();
  socket = io(API_ORIGIN || window.location.origin, { withCredentials: true, reconnectionDelayMax: 10_000 });
  return socket;
}

export function closeSocket() {
  socket?.disconnect();
  socket = null;
}

/** Sends something that needs an answer. Fails with the server's error code, or if there is no connection. */
export async function ask<Answer = unknown>(event: string, payload: object): Promise<Answer> {
  if (!socket?.connected) throw new CodedError("NETWORK");
  const reply: { ok: boolean; code?: string } = await socket
    .timeout(10_000)
    .emitWithAck(event, payload)
    .catch(() => ({ ok: false, code: "NETWORK" }));
  if (!reply.ok) throw new CodedError(reply.code ?? "UNKNOWN");
  return reply as Answer;
}

/** Short-lived signals. Nothing is queued while offline, because a late "typing" would be wrong. */
export const signalTyping = (conversationId: string, typing: boolean) =>
  socket?.connected && socket.emit("typing", { conversationId, typing });

export const signalRead = (conversationId: string) =>
  socket?.connected && socket.emit("conversation:read", { conversationId });
