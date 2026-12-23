import { sameId } from "../utils/ids.js";

/** The only user fields other people ever receive. */
export const publicUser = (user) =>
  user
    ? { id: String(user._id), fullName: user.fullName, username: user.username, avatar: user.avatar ?? "", bio: user.bio ?? "" }
    : { id: "", fullName: "", username: "", avatar: "", bio: "" };

export const ownUser = (user) => ({
  ...publicUser(user),
  email: user.email,
  connectCode: user.connectCode,
  privacy: {
    presence: user.privacy?.presence !== false,
    readReceipts: user.privacy?.readReceipts !== false,
    findable: user.privacy?.findable !== false,
  },
  statusHiddenFrom: (user.statusHiddenFrom ?? []).map(String),
  demoEndsAt: user.demo?.expiresAt ?? null,
});

export const MESSAGE_POPULATE = [
  { path: "sender", select: "fullName username avatar" },
  { path: "contact", select: "fullName username avatar bio" },
  {
    path: "replyTo",
    select: "content sender attachments contact deletedAt",
    populate: { path: "sender", select: "fullName username avatar" },
  },
];

const attachment = ({ file, kind, name, mime, size, width, height, duration, waveform }) => ({
  id: String(file), kind, name, mime, size, width, height, duration, waveform,
});

function groupReactions(reactions = []) {
  const groups = new Map();
  for (const { emoji, user } of reactions) {
    if (!groups.has(emoji)) groups.set(emoji, []);
    groups.get(emoji).push(String(user));
  }
  return [...groups].map(([emoji, userIds]) => ({ emoji, userIds }));
}

function quote(message) {
  if (!message) return null;
  const deleted = Boolean(message.deletedAt);
  return {
    id: String(message._id),
    sender: publicUser(message.sender),
    content: deleted ? "" : message.content,
    kind: deleted ? null : (message.attachments?.[0]?.kind ?? (message.contact ? "contact" : null)),
    deleted,
  };
}

/** `message` must be populated with MESSAGE_POPULATE. */
export const serializeMessage = (message) => ({
  id: String(message._id),
  conversationId: String(message.conversation),
  clientId: message.clientId ?? null,
  type: message.type ?? "message",
  sender: publicUser(message.sender),
  content: message.deletedAt ? "" : message.content,
  attachments: message.deletedAt ? [] : (message.attachments ?? []).map(attachment),
  replyTo: message.deletedAt ? null : quote(message.replyTo),
  contact: message.deletedAt || !message.contact ? null : publicUser(message.contact),
  status: message.deletedAt ? null : (message.status ?? null),
  call: message.type === "call" ? message.call : null,
  reactions: groupReactions(message.reactions),
  system: message.type === "system" ? message.system : null,
  forwarded: Boolean(message.forwarded),
  editedAt: message.editedAt ?? null,
  deletedAt: message.deletedAt ?? null,
  createdAt: message.createdAt,
});

export const memberOf = (conversation, userId) =>
  conversation.members.find((member) => sameId(member.user?._id ?? member.user, userId));
