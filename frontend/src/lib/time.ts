import { localeOf, translate } from "../i18n";
import type { Lang } from "../stores/prefs";

const DAY = 86_400_000;
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const daysAgo = (date: Date, now: Date) => Math.round((startOfDay(now) - startOfDay(date)) / DAY);

const cache = new Map<string, Intl.DateTimeFormat>();
function format(lang: Lang, options: Intl.DateTimeFormatOptions, date: Date) {
  const key = lang + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.DateTimeFormat(localeOf(lang), options));
  return cache.get(key)!.format(date);
}

export const clock = (iso: string, lang: Lang) =>
  format(lang, { hour: "numeric", minute: "2-digit", hour12: true }, new Date(iso));

/** Today, yesterday, a weekday for the past week, then a date. */
export function dayLabel(iso: string, lang: Lang, now = new Date()): string {
  const date = new Date(iso);
  const days = daysAgo(date, now);
  if (days <= 0) return translate(lang, "today");
  if (days === 1) return translate(lang, "yesterday");
  if (days < 7) return format(lang, { weekday: "long" }, date);
  const sameYear = date.getFullYear() === now.getFullYear();
  return format(lang, { day: "numeric", month: "long", ...(!sameYear && { year: "numeric" }) }, date);
}

/** Short form for the chat list: a time today, otherwise a day. */
export function listTime(iso: string, lang: Lang, now = new Date()): string {
  const days = daysAgo(new Date(iso), now);
  if (days <= 0) return clock(iso, lang);
  if (days < 7) return dayLabel(iso, lang, now);
  return format(lang, { day: "numeric", month: "numeric", year: "2-digit" }, new Date(iso));
}

export function lastSeenText(iso: string, lang: Lang, now = new Date()): string {
  const days = daysAgo(new Date(iso), now);
  const when = days <= 0 ? clock(iso, lang) : `${dayLabel(iso, lang, now)} ${clock(iso, lang)}`;
  return translate(lang, "lastSeen", { when });
}

export const duration = (seconds: number) => {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

export function fileSize(bytes: number, lang: Lang): string {
  const units = lang === "ar" ? ["بايت", "ك.ب", "م.ب"] : ["B", "KB", "MB"];
  const step = bytes < 1024 ? 0 : bytes < 1024 ** 2 ? 1 : 2;
  const value = bytes / 1024 ** step;
  return `${value >= 10 || step === 0 ? Math.round(value) : value.toFixed(1)} ${units[step]}`;
}
