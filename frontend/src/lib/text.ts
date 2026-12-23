import type { T } from "../i18n";
import type { Conversation, Message, Quote } from "../types";

export type Piece = { text: string; href?: string };

/** Splits text into plain parts and web links. Only http and https become links. */
export function linkify(text: string): Piece[] {
  const pieces: Piece[] = [];
  let end = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    // Punctuation after an address belongs to the sentence, not the link.
    let url = match[0].replace(/[.,!?;:'"،؛؟»…]+$/u, "");
    if (url.endsWith(")") && !url.includes("(")) url = url.slice(0, -1);
    if (!URL.canParse(url)) continue;
    if (match.index > end) pieces.push({ text: text.slice(end, match.index) });
    pieces.push({ text: url, href: url });
    end = match.index + url.length;
  }
  if (end < text.length) pieces.push({ text: text.slice(end) });
  return pieces;
}

/** One to three emoji and nothing else are shown large. */
export const isOnlyEmoji = (text: string) =>
  /^(?:\p{RI}\p{RI}|\p{Emoji}(?:\p{EMod}|\uFE0F\u20E3?|[\u{E0020}-\u{E007E}]+\u{E007F})?(?:\u200D\p{Emoji}(?:\p{EMod}|\uFE0F)?)*|\s){1,5}$/u.test(text) &&
  /\p{Extended_Pictographic}|\p{RI}/u.test(text) &&
  !/\d/.test(text);

const KIND_LABEL = { image: "photo", voice: "voiceMessage", file: "file", contact: "contactCard" } as const;
export const kindLabel = (kind: NonNullable<Quote["kind"]>, t: T) => t(KIND_LABEL[kind]);

export function systemText({ system, sender }: Message, myId: string, t: T): string {
  const params = {
    actor: sender.id === myId ? t("you") : sender.fullName,
    value: system?.value ?? "",
    targets: (system?.targets ?? []).join(t("listComma")),
  };
  switch (system?.event) {
    case "created": return t("sysCreated", params);
    case "renamed": return t("sysRenamed", params);
    case "added": return t("sysAdded", params);
    case "removed": return t("sysRemoved", params);
    case "left": return t("sysLeft", params);
    default: return "";
  }
}

export const quoteText = (quote: Pick<Quote, "content" | "kind" | "deleted">, t: T) =>
  quote.deleted ? t("deletedMessage") : quote.content || (quote.kind ? kindLabel(quote.kind, t) : "");

/** A call as the person reading sees it. */
export function callText({ call, sender }: Message, myId: string, t: T): string {
  if (call?.outcome === "missed") return t(sender.id === myId ? "callUnanswered" : "callMissed");
  if (call?.outcome === "declined") return t("callDeclined");
  return t(call?.kind === "video" ? "videoCall" : "voiceCall");
}

/** One line that stands for a message in lists, pins and notifications. */
export function previewText(message: Message, myId: string, t: T): string {
  if (message.type === "system") return systemText(message, myId, t);
  if (message.type === "call") return callText(message, myId, t);
  if (message.deletedAt) return t("deletedMessage");
  if (message.contact) return t("contactOf", { name: message.contact.fullName });
  const [first] = message.attachments;
  if (!first) return message.content;
  const label = first.kind === "file" ? first.name : kindLabel(first.kind, t);
  return message.content ? `${label}: ${message.content}` : label;
}

/** Arabic and Persian keyboards type ٠١٢ and ۰۱۲, which are the same digits. */
const latinDigits = (text: string) =>
  text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 15));

/** The six digits of a code, also when the whole line of the email was pasted. */
export function codeIn(text: string): string {
  const latin = latinDigits(text);
  return latin.match(/\b\d{6}\b/)?.[0] ?? latin.replace(/\D/g, "").slice(0, 6);
}

export type PersonQuery = { username: string } | { connectCode: string };

/** Reads what someone typed or pasted to find a friend: a username, a Connect ID or an invite link. */
export function personQuery(text: string): PersonQuery | null {
  let value = latinDigits(text.trim());
  if (/^https?:/i.test(value) && URL.canParse(value)) {
    const { searchParams } = new URL(value);
    value = searchParams.has("add") ? `@${searchParams.get("add")}` : (searchParams.get("code") ?? "");
  }
  if (/^\d{3}[ -]?\d{3}$/.test(value)) return { connectCode: value.replace(/\D/g, "") };
  const username = value.replace(/^@/, "");
  return /^[a-z0-9_]{1,20}$/i.test(username) ? { username } : null;
}

export const titleOf = (conversation: Conversation) => conversation.peer?.fullName ?? conversation.name;

const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/**
 * The direction of a text by the script most of its words are in. The browser's "auto" looks at the first
 * letter only, so an Arabic sentence that opens with a Latin name would be laid out backwards.
 */
export function directionOf(text: string): "rtl" | "ltr" | "auto" {
  let balance = 0;
  for (const word of text.split(/\s+/)) {
    const letter = /^https?:/.test(word) ? undefined : word.match(/\p{L}/u)?.[0];
    if (letter) balance += RTL.test(letter) ? 1 : -1;
  }
  return balance === 0 ? "auto" : balance > 0 ? "rtl" : "ltr";
}
