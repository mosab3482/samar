import { createContext, useContext } from "react";
import { usePrefs, type Lang } from "../stores/prefs";
import { ar } from "./ar";
import { en } from "./en";

type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Entry = string | Plural;
export type Key = keyof typeof ar;
export type Params = Record<string, string | number>;

const dictionaries: Record<Lang, Record<Key, Entry>> = { ar, en };
/** Arabic text with Western digits, matching codes and times typed on a keyboard. */
export const localeOf = (lang: Lang) => (lang === "ar" ? "ar-u-nu-latn" : "en-GB");
const plurals = { ar: new Intl.PluralRules("ar"), en: new Intl.PluralRules("en") };

export function translate(lang: Lang, key: Key, params: Params = {}): string {
  const entry = dictionaries[lang][key];
  const text =
    typeof entry === "string" ? entry : (entry[plurals[lang].select(Number(params.n ?? 0))] ?? entry.other);
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(params[name] ?? whole));
}

export const hasKey = (key: string): key is Key => key in ar;

export type T = (key: Key, params?: Params) => string;

/** Lets one part of the page speak another language than the rest. */
export const LocaleContext = createContext<Lang | null>(null);

export function useLang(): Lang {
  const chosen = usePrefs((state) => state.lang);
  return useContext(LocaleContext) ?? chosen;
}

export function useT(): T {
  const lang = useLang();
  return (key, params) => translate(lang, key, params);
}

/** For code outside React, such as toasts raised by socket events. */
export const t: T = (key, params) => translate(usePrefs.getState().lang, key, params);
