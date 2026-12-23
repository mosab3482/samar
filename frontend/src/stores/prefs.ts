import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Lang = "ar" | "en";
export type Theme = "system" | "light" | "dark";
export const PALETTES = ["samar", "palm", "sea", "pomegranate", "lavender", "coffee", "sunset", "ink"] as const;
export type Palette = (typeof PALETTES)[number];
export type TextSize = "small" | "normal" | "large";

interface Prefs {
  lang: Lang;
  theme: Theme;
  palette: Palette;
  textSize: TextSize;
  /** The background of every chat, and of the chats that have their own. */
  wallpaper: string;
  chatWallpapers: Record<string, string>;
  /** How much a picture behind a chat is softened, in percent. */
  soften: number;
  sound: boolean;
  notifications: boolean;
  enterSends: boolean;
  recentEmoji: string[];
  set: (changes: Partial<Omit<Prefs, "set">>) => void;
}

const browserLang = (): Lang =>
  typeof navigator !== "undefined" && !/^ar\b/i.test(navigator.language) ? "en" : "ar";

export const usePrefs = create<Prefs>()(
  persist(
    (set) => ({
      lang: browserLang(),
      theme: "system",
      palette: "samar",
      textSize: "normal",
      wallpaper: "plain",
      chatWallpapers: {},
      soften: 20,
      sound: true,
      notifications: false,
      enterSends: true,
      recentEmoji: [],
      set,
    }),
    { name: "samar-prefs" },
  ),
);

/** Keeps the page in step with the preferences. The first paint is handled in index.html. */
export function applyPrefs() {
  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    const { lang, theme, palette, textSize } = usePrefs.getState();
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    root.dataset.theme = theme === "system" ? (dark.matches ? "dark" : "light") : theme;
    root.dataset.palette = palette;
    root.dataset.text = textSize;
  };
  apply();
  dark.addEventListener("change", apply);
  usePrefs.subscribe(apply);
}
