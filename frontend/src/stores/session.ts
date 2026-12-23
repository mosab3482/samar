import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Message } from "../types";

/** Messages this browser is still sending, or failed to send. */
interface Outbox {
  items: Message[];
  add: (message: Message) => void;
  mark: (clientId: string, delivery: Message["delivery"]) => void;
  remove: (clientId: string) => void;
}

export const useOutbox = create<Outbox>((set) => ({
  items: [],
  add: (message) => set(({ items }) => ({ items: [...items, message] })),
  mark: (clientId, delivery) =>
    set(({ items }) => ({ items: items.map((m) => (m.clientId === clientId ? { ...m, delivery } : m)) })),
  remove: (clientId) => set(({ items }) => ({ items: items.filter((m) => m.clientId !== clientId) })),
}));

interface Drafts {
  drafts: Record<string, string>;
  setDraft: (conversationId: string, text: string) => void;
  clear: () => void;
}

export const useDrafts = create<Drafts>()(
  persist(
    (set) => ({
      drafts: {},
      setDraft: (id, text) =>
        set(({ drafts }) => {
          const rest = { ...drafts };
          delete rest[id];
          return { drafts: text.trim() ? { ...rest, [id]: text } : rest };
        }),
      clear: () => set({ drafts: {} }),
    }),
    { name: "samar-drafts" },
  ),
);

/** Who is typing where. An entry clears itself if the "stopped" signal never arrives. */
interface Typing {
  typing: Record<string, string[]>;
  setTyping: (conversationId: string, userId: string, on: boolean) => void;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const useTyping = create<Typing>((set, get) => ({
  typing: {},
  setTyping: (conversationId, userId, on) => {
    const key = `${conversationId}:${userId}`;
    clearTimeout(timers.get(key));
    if (on) timers.set(key, setTimeout(() => get().setTyping(conversationId, userId, false), 6000));
    set(({ typing }) => {
      const others = (typing[conversationId] ?? []).filter((id) => id !== userId);
      return { typing: { ...typing, [conversationId]: on ? [...others, userId] : others } };
    });
  },
}));

interface Connection {
  online: boolean;
  /** Goes up with every successful connection, so effects can repeat signals that need one. */
  epoch: number;
  setOnline: (online: boolean) => void;
}

export const useConnection = create<Connection>((set) => ({
  online: true,
  epoch: 0,
  setOnline: (online) => set(({ epoch }) => ({ online, epoch: online ? epoch + 1 : epoch })),
}));
