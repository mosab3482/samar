import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Attachment, Conversation, Message, PublicUser, Quote } from "../../types";

/** A conversation that lives in this page only. It follows the same steps as the real one: sending, sent, read. */

const person = (id: string, fullName: string): PublicUser => ({ id, fullName, username: id, avatar: "", bio: "" });
export const layla = person("layla", "ليلى حسن");
export const maya = person("maya", "Maya Brooks");
export const omar = person("omar", "عمر خالد");
export const nour = person("nour", "نور الدين");

export interface LocalMessage extends Message {
  delivered: boolean;
  hiddenFor: string[];
}

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** How long a message takes to cross to the other screen, in ms. */
export const TRAVEL = 720;

let serial = 0;
interface Line {
  ago?: number;
  attachments?: Attachment[];
  replyTo?: LocalMessage | null;
  reactions?: Message["reactions"];
  delivered?: boolean;
}

export function line(sender: PublicUser, content: string, { ago = 0, attachments = [], replyTo = null, reactions = [], delivered = true }: Line = {}): LocalMessage {
  const id = `local${++serial}`;
  return {
    id, conversationId: "local", clientId: id, type: "message", sender, content, attachments, reactions, delivered,
    replyTo: replyTo && quoteOf(replyTo), hiddenFor: [], system: null, contact: null, status: null, call: null, forwarded: false, editedAt: null, deletedAt: null,
    createdAt: new Date(Date.now() - ago * 60_000).toISOString(),
  };
}

const quoteOf = (m: Message): Quote => ({ id: m.id, sender: m.sender, content: m.content, kind: m.attachments[0]?.kind ?? null, deleted: false });

interface Options {
  name?: string;
  pinned?: string[];
}

export type LocalChat = ReturnType<typeof useLocalChat>;

export function useLocalChat(people: PublicUser[], start: () => LocalMessage[], { name, pinned = [] }: Options = {}) {
  const [messages, setMessages] = useState(start);
  const [writing, setWriting] = useState<string[]>([]);
  const [pins, setPins] = useState(pinned);
  const [readAt, setReadAt] = useState(() => Object.fromEntries(people.map((p) => [p.id, new Date().toISOString()])));
  const [crossing, setCrossing] = useState<{ from: string; key: number } | null>(null);
  const timers = useRef(new Set<number>());

  useEffect(() => {
    const running = timers.current;
    return () => running.forEach((timer) => clearTimeout(timer));
  }, []);

  const later = useCallback((ms: number, run: () => void) => {
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      run();
    }, reducedMotion() ? 0 : ms);
    timers.current.add(timer);
  }, []);

  const change = useCallback((id: string, update: (message: LocalMessage) => Partial<LocalMessage>) => {
    setMessages((now) => now.map((m) => (m.id === id ? { ...m, ...update(m) } : m)));
  }, []);

  const actions = useMemo(
    () => ({
      send(from: PublicUser, content: string, replyTo: LocalMessage | null = null) {
        const message = line(from, content, { replyTo, delivered: false });
        setMessages((now) => [...now, message].slice(-16));
        setWriting((now) => now.filter((id) => id !== from.id));
        setCrossing({ from: from.id, key: serial });
        later(TRAVEL, () => change(message.id, () => ({ delivered: true })));
        later(TRAVEL + 650, () => setReadAt((now) => Object.fromEntries(Object.keys(now).map((id) => [id, new Date().toISOString()]))));
      },
      write: (who: string, on: boolean) =>
        setWriting((now) => (now.includes(who) === on ? now : on ? [...now, who] : now.filter((id) => id !== who))),
      edit: (id: string, content: string) => change(id, () => ({ content, editedAt: new Date().toISOString() })),
      removeForAll: (id: string) => {
        change(id, () => ({ content: "", attachments: [], reactions: [], replyTo: null, deletedAt: new Date().toISOString() }));
        setPins((now) => now.filter((pin) => pin !== id));
      },
      hide: (id: string, viewer: string) => change(id, (m) => ({ hiddenFor: [...m.hiddenFor, viewer] })),
      react: (id: string, who: string, emoji: string) =>
        change(id, ({ reactions }) => {
          const had = reactions.some((r) => r.emoji === emoji && r.userIds.includes(who));
          const rest = reactions.map((r) => ({ ...r, userIds: r.userIds.filter((u) => u !== who) }));
          if (!had) {
            const same = rest.find((r) => r.emoji === emoji);
            if (same) same.userIds.push(who);
            else rest.push({ emoji, userIds: [who] });
          }
          return { reactions: rest.filter((r) => r.userIds.length) };
        }),
      pin: (id: string, on: boolean) => setPins((now) => (on ? [...now, id] : now.filter((pin) => pin !== id))),
      restart: (next: LocalMessage[]) => setMessages(next),
    }),
    [change, later],
  );

  return { people, name, messages, writing, pins, readAt, crossing, ...actions };
}

/** Ids appear in the page, so each screen needs its own. */
const own = (viewer: string, id: string) => `${viewer}-${id}`;

/** The conversation as one person sees it. */
export function viewOf(chat: LocalChat, viewer: string) {
  const messages = chat.messages
    .filter((m) => !m.hiddenFor.includes(viewer) && (m.delivered || m.sender.id === viewer))
    .map((m): LocalMessage => ({
      ...m,
      id: own(viewer, m.id),
      replyTo: m.replyTo && { ...m.replyTo, id: own(viewer, m.replyTo.id) },
      delivery: m.delivered ? undefined : "sending",
    }));
  const peer = chat.name ? null : chat.people.find((p) => p.id !== viewer)!;
  const conversation: Conversation = {
    id: "local", type: peer ? "direct" : "group", name: chat.name ?? "", description: "", avatar: "",
    peer: peer && { ...peer, online: true, lastSeenAt: null },
    members: chat.people.map((user) => ({ user, role: "admin", readAt: chat.readAt[user.id] })),
    canSend: true, sendBlocker: null, unread: 0, muted: false, archived: false, pinned: false,
    lastMessage: messages.at(-1) ?? null, lastActivityAt: "",
  };
  const source = (m: Message) => chat.messages.find((x) => own(viewer, x.id) === m.id)!;
  return { messages, conversation, source, pins: chat.pins.map((id) => own(viewer, id)), writing: chat.writing.filter((id) => id !== viewer) };
}
