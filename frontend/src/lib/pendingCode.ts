/** A code that was sent by email and not typed yet. */
export interface PendingCode {
  purpose: "signup" | "reset";
  id: string;
  /** What the person typed: an email, or a username when recovering a password. */
  to: string;
  sentAt: number;
}

const KEY = "samar-code";
const LASTS = 10 * 60_000;

/** Kept for this tab, because phones often close the page while the person reads the code in the mail app. */
export function keepPending(pending: PendingCode | null) {
  if (pending) sessionStorage.setItem(KEY, JSON.stringify(pending));
  else sessionStorage.removeItem(KEY);
}

export function pendingCode(now = Date.now()): PendingCode | null {
  try {
    const pending = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as PendingCode | null;
    return pending && now - pending.sentAt < LASTS ? pending : null;
  } catch {
    return null;
  }
}
