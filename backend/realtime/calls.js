import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import User from "../models/User.js";
import { assertCanSend, loadConversation } from "../services/conversationAccess.js";
import { excuse } from "../services/demo.js";
import { postCall } from "../services/messages.js";
import { isBot, sharePresence } from "../services/relationships.js";
import { publicUser } from "../services/serialize.js";
import { HttpError, badRequest, notFound } from "../utils/errors.js";
import { sameId } from "../utils/ids.js";
import { callSchema, callSignalSchema, callStartSchema } from "../utils/schemas.js";
import { emitTo, emitToSocket, userRoom } from "./hub.js";

const MAX_STARTS_PER_MINUTE = 10;

/**
 * Calls between two friends. Sound and picture go straight from browser to browser. This side only
 * introduces the two, and forgets the call when it ends. Like live events, it lives in one process.
 */
const calls = new Map();
const callOf = new Map(); // user id → call id
const starts = new Map(); // user id → times of recent calls

const other = (call, userId) => (userId === call.caller ? call.callee : call.caller);

function assertNotFlooding(userId) {
  const since = Date.now() - 60_000;
  const recent = (starts.get(userId) ?? []).filter((time) => time > since);
  if (recent.length >= MAX_STARTS_PER_MINUTE) throw new HttpError(429, "RATE_LIMITED", "Too many calls");
  starts.set(userId, [...recent, Date.now()]);
  setTimeout(() => {
    if (starts.get(userId)?.every((time) => time <= Date.now() - 60_000)) starts.delete(userId);
  }, 61_000).unref();
}

/** Ends a call for both and leaves a line about it in the chat. */
async function finish(call, reason) {
  if (!calls.delete(call.id)) return;
  clearTimeout(call.ringing);
  for (const timer of call.lost.values()) clearTimeout(timer);
  for (const id of [call.caller, call.callee]) if (callOf.get(id) === call.id) callOf.delete(id);
  emitTo([call.caller, call.callee], "call:ended", { callId: call.id, reason });
  const outcome = call.answeredAt ? "answered" : reason === "declined" ? "declined" : "missed";
  const seconds = call.answeredAt ? Math.round((Date.now() - call.answeredAt) / 1000) : 0;
  await postCall(call.conversation, call.caller, { kind: call.kind, outcome, seconds });
}

const end = (call, reason) => finish(call, reason).catch((error) => console.error("Could not record a call", error));

const invitation = (call) => ({
  callId: call.id, conversationId: String(call.conversation._id), kind: call.kind, from: call.from,
});

async function start(socket, { conversationId, kind }) {
  const { userId } = socket.data;
  const [viewer, conversation] = await Promise.all([User.findById(userId).lean(), loadConversation(userId, conversationId)]);
  if (conversation.type !== "direct") throw badRequest("DIRECT_ONLY", "Calls are between two people");
  await assertCanSend(viewer, conversation);
  const peerId = String(conversation.members.find((member) => !sameId(member.user, userId)).user);
  const peer = await User.findById(peerId).lean();
  assertNotFlooding(userId);
  if (callOf.has(userId)) throw new HttpError(409, "ALREADY_IN_CALL", "You are in a call");

  const call = {
    id: randomUUID(), kind, conversation, caller: userId, callee: peerId, from: publicUser(viewer),
    sockets: { [userId]: socket.id }, lost: new Map(), answeredAt: null,
    // Whether the other person is away is not told: the call simply is not answered.
    ringing: setTimeout(() => end(call, "no-answer"), env.ringMs).unref(),
  };
  calls.set(call.id, call);
  callOf.set(userId, call.id);
  if (callOf.has(peerId)) {
    // "Busy" gives away that someone is online, so it is only said to people who may know that.
    if (sharePresence(viewer, peer)) setImmediate(() => end(call, "busy"));
  } else {
    callOf.set(peerId, call.id);
    emitTo(peerId, "call:incoming", invitation(call));
    if (isBot(peer)) void excuse(peer, viewer, conversation, () => end(call, "declined"));
  }
  return { callId: call.id };
}

/** The call, if this person is in it. Once it is answered, only the two browsers that are talking count. */
function join(socket, callId) {
  const { userId } = socket.data;
  const call = calls.get(callId);
  const mine = call && callOf.get(userId) === callId;
  if (!mine || (call.answeredAt && call.sockets[userId] !== socket.id)) throw notFound("Call not found");
  return call;
}

function accept(socket, { callId }) {
  const { userId } = socket.data;
  const call = join(socket, callId);
  if (call.callee !== userId || call.answeredAt) throw notFound("Call not found");
  clearTimeout(call.ringing);
  call.answeredAt = Date.now();
  call.sockets[userId] = socket.id;
  emitToSocket(call.sockets[call.caller], "call:accepted", { callId });
  socket.to(userRoom(userId)).emit("call:ended", { callId, reason: "elsewhere" });
}

function signal(socket, { callId, ...data }) {
  const call = join(socket, callId);
  if (!call.answeredAt) throw notFound("Call not found");
  emitToSocket(call.sockets[other(call, socket.data.userId)], "call:signal", { callId, ...data });
}

function hangUp(socket, { callId }) {
  const call = join(socket, callId);
  void end(call, call.answeredAt ? "ended" : socket.data.userId === call.caller ? "cancelled" : "declined");
}

/** After a short loss of connection the talk goes on, because it never went through this server. */
function resume(socket, { callId }) {
  const { userId } = socket.data;
  const call = calls.get(callId);
  if (!call || callOf.get(userId) !== callId || !call.sockets[userId]) throw notFound("Call not found");
  clearTimeout(call.lost.get(userId));
  call.lost.delete(userId);
  call.sockets[userId] = socket.id;
  // The answer may have come while the caller was away.
  return { answered: Boolean(call.answeredAt) };
}

export function attachCalls(socket, on) {
  const { userId } = socket.data;
  on("call:start", callStartSchema, (data) => start(socket, data));
  on("call:accept", callSchema, (data) => accept(socket, data));
  on("call:signal", callSignalSchema, (data) => signal(socket, data));
  on("call:end", callSchema, (data) => hangUp(socket, data));
  on("call:resume", callSchema, (data) => resume(socket, data));

  // Someone who opens the app while it rings hears it too.
  const waiting = calls.get(callOf.get(userId));
  if (waiting && waiting.callee === userId && !waiting.answeredAt) socket.emit("call:incoming", invitation(waiting));

  socket.on("disconnect", () => {
    const call = calls.get(callOf.get(userId));
    if (call?.sockets[userId] !== socket.id) return;
    const reason = call.answeredAt ? "lost" : "cancelled";
    call.lost.set(userId, setTimeout(() => end(call, reason), env.callGraceMs).unref());
  });
}

/** Friends who part or block each other stop talking at once. */
export function endCallBetween(a, b) {
  const call = calls.get(callOf.get(String(a)));
  if (call && [call.caller, call.callee].includes(String(b))) void end(call, "ended");
}
