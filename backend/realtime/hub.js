/** Sends events to people, wherever they are connected. Services use this and never touch Socket.IO. */
let io = null;

export const userRoom = (userId) => `user:${userId}`;

export function setServer(server) {
  io = server;
}

export function emitTo(userIds, event, payload) {
  const rooms = [userIds].flat().map(userRoom);
  if (io && rooms.length) io.to(rooms).emit(event, payload);
}

/** Sends an event to one open page, such as the one that is in a call. */
export function emitToSocket(socketId, event, payload) {
  io?.to(socketId).emit(event, payload);
}

/** Drops the live connections of someone whose sessions were just invalidated. */
export function disconnectUser(userId) {
  io?.in(userRoom(userId)).disconnectSockets(true);
}
