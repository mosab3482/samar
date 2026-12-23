import { beforeEach, describe, expect, test, vi } from "vitest";
import { ar } from "../i18n/ar";
import { en } from "../i18n/en";
import { translate, type Key } from "../i18n";
import type { Conversation, Message } from "../types";
import { addMessage, allMessages, readersOf, receiveInList, removeMessage, updateMessage, type Pages } from "./messageCache";
import { codeIn, directionOf, isOnlyEmoji, linkify, personQuery } from "./text";
import { keepPending, pendingCode } from "./pendingCode";
import { dayLabel, duration, listTime } from "./time";

const user = (id: string) => ({ id, fullName: id, username: id, avatar: "", bio: "" });
const message = (id: string, minute: number, extra: Partial<Message> = {}): Message => ({
  id, conversationId: "c1", clientId: null, type: "message", sender: user("a"), content: id, attachments: [], replyTo: null,
  reactions: [], system: null, contact: null, status: null, call: null, forwarded: false, editedAt: null, deletedAt: null,
  createdAt: new Date(Date.UTC(2026, 0, 1, 20, minute)).toISOString(), ...extra,
});
const pages = (...groups: Message[][]): Pages => ({
  pages: groups.map((messages) => ({ messages, nextCursor: null })), pageParams: groups.map(() => null),
});
const ids = (data: Pages | undefined) => allMessages(data).map((m) => m.id);

describe("message cache", () => {
  const data = pages([message("m3", 3), message("m4", 4)], [message("m1", 1), message("m2", 2)]);

  test("reads oldest to newest across pages", () => expect(ids(data)).toEqual(["m1", "m2", "m3", "m4"]));
  test("adds once, in order, even if events arrive swapped", () => {
    const late = addMessage(addMessage(data, message("m6", 6)), message("m5", 5));
    expect(ids(addMessage(late, message("m5", 5)))).toEqual(["m1", "m2", "m3", "m4", "m5", "m6"]);
  });
  test("deleting a message also empties the quotes of it", () => {
    const quote = { id: "m1", sender: user("a"), content: "m1", kind: null, deleted: false };
    const withReply = addMessage(data, message("m5", 5, { replyTo: quote }))!;
    const after = updateMessage(withReply, message("m1", 1, { content: "", deletedAt: "2026-01-02" }));
    expect(allMessages(after).at(-1)!.replyTo).toMatchObject({ deleted: true, content: "" });
  });
  test("removes from any page", () => expect(ids(removeMessage(data, "m2"))).toEqual(["m1", "m3", "m4"]));
});

describe("chat list", () => {
  const chat = (id: string, extra: Partial<Conversation> = {}) =>
    ({ id, unread: 0, pinned: false, lastActivityAt: "2026-01-01T00:00:00.000Z", lastMessage: null, members: [], ...extra }) as unknown as Conversation;

  test("a new message moves its chat up and counts, below pinned chats", () => {
    const list = [chat("p", { pinned: true }), chat("c2"), chat("c1")];
    const next = receiveInList(list, message("m", 1), { mine: false, reading: false })!;
    expect(next.map((c) => [c.id, c.unread])).toEqual([["p", 0], ["c1", 1], ["c2", 0]]);
  });
  test("my own messages, open chats and repeated events do not count", () => {
    const once = receiveInList([chat("c1")], message("m", 1), { mine: false, reading: false })!;
    expect(receiveInList(once, message("m", 1), { mine: false, reading: false })![0].unread).toBe(1);
    expect(receiveInList([chat("c1")], message("m", 1), { mine: true, reading: false })![0].unread).toBe(0);
    expect(receiveInList([chat("c1")], message("m", 1), { mine: false, reading: true })![0].unread).toBe(0);
  });
  test("a missed call counts as news, an answered one does not", () => {
    const call = (outcome: "missed" | "answered") => message("m", 1, { type: "call", call: { kind: "voice", outcome, seconds: 0 } });
    expect(receiveInList([chat("c1")], call("missed"), { mine: false, reading: false })![0].unread).toBe(1);
    expect(receiveInList([chat("c1")], call("answered"), { mine: false, reading: false })![0].unread).toBe(0);
  });
  test("readers exclude the author and people who hide read marks", () => {
    const m = message("m", 1);
    const member = (id: string, readAt: string | null) => ({ user: user(id), role: "member" as const, readAt });
    const c = chat("c1", { members: [member("a", m.createdAt), member("b", m.createdAt), member("c", null)] });
    expect(readersOf(m, c)).toBe(1);
  });
});

describe("text", () => {
  test("links stop before punctuation and never run scripts", () => {
    expect(linkify("انظر https://example.com/a?b=1، ثم عد")).toEqual([
      { text: "انظر " }, { text: "https://example.com/a?b=1", href: "https://example.com/a?b=1" }, { text: "، ثم عد" },
    ]);
    expect(linkify("(https://x.org)").map((p) => p.href)).toEqual([undefined, "https://x.org", undefined]);
    expect(linkify("javascript:alert(1)")).toEqual([{ text: "javascript:alert(1)" }]);
    expect(linkify("https://en.wikipedia.org/wiki/Samar_(name)")[0].href).toContain("(name)");
  });
  test("large emoji only for emoji", () => {
    expect(["😄", "❤️", "👨‍👩‍👧 🎉", "🇸🇦"].map(isOnlyEmoji)).toEqual([true, true, true, true]);
    expect(["7", "123", "ok 😄", "", "#"].map(isOnlyEmoji)).toEqual([false, false, false, false, false]);
  });
});

describe("time", () => {
  const now = new Date(2026, 5, 15, 0, 30);
  test("yesterday is a calendar day, not 24 hours", () => {
    expect(dayLabel(new Date(2026, 5, 14, 23, 50).toISOString(), "en", now)).toBe("Yesterday");
    expect(dayLabel(new Date(2026, 5, 15, 0, 5).toISOString(), "ar", now)).toBe("اليوم");
    expect(listTime(new Date(2026, 5, 11).toISOString(), "en", now)).toBe("Thursday");
  });
  test("durations", () => expect([0, 9.6, 75].map(duration)).toEqual(["0:00", "0:10", "1:15"]));
});

describe("translations", () => {
  const params = (key: Key, dictionary: Record<string, unknown>) =>
    [...new Set(JSON.stringify(dictionary[key]).match(/\{(?!n\})\w+\}/g) ?? [])].sort();
  test("both languages use the same placeholders", () => {
    for (const key of Object.keys(ar) as Key[]) expect([key, params(key, en)]).toEqual([key, params(key, ar)]);
  });
  test("Arabic plurals", () => {
    expect([1, 2, 5, 11].map((n) => translate("ar", "members", { n }))).toEqual(["عضو واحد", "عضوان", "5 أعضاء", "11 عضواً"]);
  });
});

describe("directionOf", () => {
  test.each([
    ["مرحبا Maya", "auto"],
    ["Maya وصلت قبل قليل", "rtl"],
    ["I know “الشاي”! On my way", "ltr"],
    ["الخريطة https://maps.example.com/a-very-long-address", "rtl"],
    ["أرسل quarterly-plan-v2.pdf إلى Omar قبل 9:00!", "rtl"],
    ["8:30 😄", "auto"],
  ])("%s", (text, direction) => expect(directionOf(text)).toBe(direction));
});

describe("finding a person", () => {
  test.each([
    ["omar", { username: "omar" }],
    [" @Omar_99 ", { username: "Omar_99" }],
    ["222222", { connectCode: "222222" }],
    ["222 222", { connectCode: "222222" }],
    ["٢٢٢٢٢٢", { connectCode: "222222" }],
    ["@222222", { username: "222222" }],
    ["https://samar.example/friends?add=omar", { username: "omar" }],
    ["https://samar.example/friends?code=222222", { connectCode: "222222" }],
    ["https://samar.example/friends", null],
    ["عمر خالد", null],
    ["", null],
  ])("reads %s", (text, expected) => expect(personQuery(text)).toEqual(expected));
});

describe("typing a code from an email", () => {
  test.each([
    ["482913", "482913"],
    ["48", "48"],
    ["٤٨٢٩١٣", "482913"],
    ["۴۸۲۹۱۳", "482913"],
    ["482 913", "482913"],
    ["4829137", "482913"],
    ["Your Samar code: 482913", "482913"],
    ["رمزك في سمر: 482913", "482913"],
    ["The code works for 10 minutes: 482913", "482913"],
    ["hello", ""],
  ])("reads %s", (text, expected) => expect(codeIn(text)).toBe(expected));
});

describe("a code that is waiting", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => kept.set(key, value),
      removeItem: (key: string) => kept.delete(key),
    });
    return () => vi.unstubAllGlobals();
  });
  const pending = { purpose: "signup", id: "abc", to: "layla@example.com", sentAt: 1_000_000 } as const;
  const minutes = (n: number) => pending.sentAt + n * 60_000;

  test("survives a reload, because phones close the page while the mail app is open", () => {
    keepPending(pending);
    expect(pendingCode(minutes(9))).toEqual(pending);
  });
  test("is dropped once it cannot work any more", () => {
    keepPending(pending);
    expect(pendingCode(minutes(11))).toBeNull();
  });
  test("is dropped when it is done", () => {
    keepPending(pending);
    keepPending(null);
    expect(pendingCode(minutes(1))).toBeNull();
  });
  test("ignores something else stored in its place", () => {
    sessionStorage.setItem("samar-code", "{not json");
    expect(pendingCode(minutes(1))).toBeNull();
  });
});
