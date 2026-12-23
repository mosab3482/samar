import type { InfiniteData } from "@tanstack/react-query";
import type { Conversation, Message, MessagePage } from "../types";

/** pages[0] is the newest page, and each page is ordered oldest first. */
export type Pages = InfiniteData<MessagePage, string | null>;

const mapPages = (data: Pages, change: (messages: Message[]) => Message[]): Pages => ({
  ...data,
  pages: data.pages.map((page) => ({ ...page, messages: change(page.messages) })),
});

export const allMessages = (data: Pages | undefined): Message[] =>
  data ? data.pages.toReversed().flatMap((page) => page.messages) : [];

export function addMessage(data: Pages | undefined, message: Message): Pages | undefined {
  if (!data?.pages.length) return data;
  if (data.pages.some((page) => page.messages.some((m) => m.id === message.id))) return updateMessage(data, message);
  const [newest, ...older] = data.pages;
  // Two people can write at the same moment, so events may arrive slightly out of order.
  const messages = [...newest.messages, message].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { ...data, pages: [{ ...newest, messages }, ...older] };
}

/** Replaces a message, and refreshes the quotes that point to it. */
export function updateMessage(data: Pages | undefined, message: Message): Pages | undefined {
  if (!data) return data;
  return mapPages(data, (messages) =>
    messages.map((m) => {
      if (m.id === message.id) return message;
      if (m.replyTo?.id !== message.id) return m;
      const deleted = Boolean(message.deletedAt);
      return { ...m, replyTo: { ...m.replyTo, content: message.content, deleted, kind: deleted ? null : m.replyTo.kind } };
    }),
  );
}

export const removeMessage = (data: Pages | undefined, id: string): Pages | undefined =>
  data && mapPages(data, (messages) => messages.filter((m) => m.id !== id));

/** Pinned first, then the most recent activity. */
export const sortConversations = (list: Conversation[]): Conversation[] =>
  list.toSorted(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.lastActivityAt.localeCompare(a.lastActivityAt),
  );

export function upsertConversation(list: Conversation[] | undefined, conversation: Conversation) {
  if (!list) return list;
  return sortConversations([conversation, ...list.filter((c) => c.id !== conversation.id)]);
}

/** Applies an incoming message to its row in the list. */
export function receiveInList(
  list: Conversation[] | undefined,
  message: Message,
  { mine, reading }: { mine: boolean; reading: boolean },
) {
  if (!list) return list;
  const isNews = message.type === "message" || message.call?.outcome === "missed";
  const counts = !mine && !reading && isNews;
  return sortConversations(
    list.map((c) => {
      if (c.id !== message.conversationId || c.lastMessage?.id === message.id) return c;
      return { ...c, lastMessage: message, lastActivityAt: message.createdAt, unread: c.unread + (counts ? 1 : 0) };
    }),
  );
}

/** How many other people have read a message. */
export const readersOf = (message: Message, conversation: Conversation) =>
  conversation.members.filter(
    (m) => m.user.id !== message.sender.id && m.readAt !== null && m.readAt >= message.createdAt,
  ).length;
