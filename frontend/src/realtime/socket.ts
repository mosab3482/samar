import { io, type Socket } from "socket.io-client";
import { api, API_ORIGIN, CodedError, errorOf } from "../lib/api";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL?.replace(/\/+$/, "");

let socket: Socket | null = null;

export function openSocket(): Socket {
  socket?.disconnect();
  const opened = io(SOCKET_URL || API_ORIGIN || window.location.origin, {
    withCredentials: true,
    reconnectionDelayMax: 10_000,
    ...(SOCKET_URL && { auth: (send: Send) => void bringTicket(send, () => opened.io.engine.close()) }),
  });
  socket = opened;
  return opened;
}

type Send = (credentials: { ticket: string }) => void;

/** The sign-in cookie does not reach another domain, so every connection there brings a fresh ticket. */
async function bringTicket(send: Send, tryAgain: () => void) {
  try {
    send((await api.post<{ ticket: string }>("/auth/socket-ticket")).data);
  } catch (error) {
    // Only a refusal means the session is over. After any other failure the connection starts again.
    if (errorOf(error).status === 401) send({ ticket: "" });
    else tryAgain();
  }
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
