import { t } from "../i18n";
import { mediaUrl } from "../lib/api";
import { previewText, titleOf } from "../lib/text";
import { usePrefs } from "../stores/prefs";
import type { CallKind, Conversation, Message, PublicUser } from "../types";

let sound: HTMLAudioElement | null = null;

export function playSound() {
  if (!usePrefs.getState().sound) return;
  sound ??= new Audio("/pop.mp3");
  sound.currentTime = 0;
  // Browsers refuse sound until the first click on the page. Silence is fine then.
  sound.play().catch(() => {});
}

const allowed = () =>
  usePrefs.getState().notifications && document.hidden && "Notification" in window && Notification.permission === "granted";

export function notify(message: Message, conversation: Conversation, myId: string, open: () => void) {
  if (!allowed()) return;
  const text = previewText(message, myId, t);
  try {
    const note = new Notification(titleOf(conversation) || t("newMessageFrom"), {
      body: conversation.type === "group" ? `${message.sender.fullName}: ${text}` : text,
      icon: message.sender.avatar ? mediaUrl(message.sender.avatar) : "/favicon.svg",
      tag: conversation.id, // one notification per chat, not a pile
    });
    note.onclick = () => {
      window.focus();
      open();
      note.close();
    };
  } catch {
    // Android browsers only allow notifications from a service worker.
  }
}

/** Stays until the call is answered or over. Returns how to take it away. */
export function notifyCall(peer: PublicUser, kind: CallKind): (() => void) | undefined {
  if (!allowed()) return;
  try {
    const note = new Notification(peer.fullName, {
      body: t(kind === "video" ? "callIncomingVideo" : "callIncomingVoice"),
      icon: peer.avatar ? mediaUrl(peer.avatar) : "/favicon.svg",
      tag: "call",
      requireInteraction: true,
    });
    note.onclick = () => window.focus();
    return () => note.close();
  } catch {
    // As above.
  }
}
