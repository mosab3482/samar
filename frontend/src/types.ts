export interface PublicUser {
  id: string;
  fullName: string;
  username: string;
  avatar: string;
  bio: string;
}

export interface Me extends PublicUser {
  email: string;
  connectCode: string;
  privacy: { presence: boolean; readReceipts: boolean; findable: boolean };
  /** Friends who are not shown this person's statuses. */
  statusHiddenFrom: string[];
  /** Set for guests who are trying the app. Their conversations are erased at this time. */
  demoEndsAt: string | null;
}

export interface Friend extends PublicUser {
  online: boolean;
  lastSeenAt: string | null;
}

/** What someone is to the person who is signed in. */
export type Relation = "self" | "friend" | "sent" | "received" | "blocked" | "none";

export interface FriendRequest {
  id: string;
  user: PublicUser;
  createdAt: string;
}

export interface FriendsData {
  friends: Friend[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export interface Attachment {
  id: string;
  kind: "image" | "voice" | "file";
  name: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  duration?: number;
  waveform?: number[];
  /** A local preview, while the file is still being sent. */
  localUrl?: string;
}

export interface Quote {
  id: string;
  sender: PublicUser;
  content: string;
  kind: Attachment["kind"] | "contact" | null;
  deleted: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  clientId: string | null;
  type: "message" | "system" | "call";
  sender: PublicUser;
  content: string;
  attachments: Attachment[];
  replyTo: Quote | null;
  reactions: { emoji: string; userIds: string[] }[];
  system: { event: "created" | "renamed" | "added" | "removed" | "left"; targets?: string[]; value?: string } | null;
  /** A person passed on in the chat. */
  contact: PublicUser | null;
  /** The status this message answers. */
  status: { kind: "text" | "image"; text: string } | null;
  /** How a call went. The sender is whoever called. */
  call: { kind: CallKind; outcome: "answered" | "missed" | "declined"; seconds: number } | null;
  forwarded: boolean;
  editedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  /** Only on messages that this browser is still sending. */
  delivery?: "sending" | "failed";
}

export type CallKind = "voice" | "video";
export type StatusStyle = "night" | "lamp" | "dusk" | "palm" | "sea" | "clay";

/** A text or a photo that friends can see for a day. */
export interface Status {
  id: string;
  kind: "text" | "image";
  text: string;
  style: StatusStyle;
  image: { id: string; width?: number; height?: number } | null;
  createdAt: string;
  expiresAt: string;
}

export interface StatusFeed {
  mine: (Status & { views: number })[];
  friends: { user: PublicUser; items: (Status & { seen: boolean })[] }[];
}

export interface Member {
  user: PublicUser;
  role: "admin" | "member";
  readAt: string | null;
}

export type SendBlocker = "NOT_FRIENDS" | "BLOCKED_BY_ME" | "UNAVAILABLE";

export interface Conversation {
  id: string;
  type: "direct" | "group";
  name: string;
  description: string;
  avatar: string;
  peer: Friend | null;
  members: Member[];
  canSend: boolean;
  sendBlocker: SendBlocker | null;
  unread: number;
  muted: boolean;
  archived: boolean;
  pinned: boolean;
  lastMessage: Message | null;
  lastActivityAt: string;
}

export interface MessagePage {
  /** Oldest first. */
  messages: Message[];
  nextCursor: string | null;
}
