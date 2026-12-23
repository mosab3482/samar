import type { StatusStyle } from "../../types";

/** The backgrounds of text statuses. The server knows their names only. */
export const LOOKS: Record<StatusStyle, { background: string; color: string }> = {
  night: { background: "linear-gradient(165deg, #0b1524, #21466f)", color: "#f5f9fd" },
  lamp: { background: "linear-gradient(165deg, #f5bd60, #e79d32)", color: "#2a1b02" },
  dusk: { background: "linear-gradient(170deg, #33264f, #7d4159 60%, #b4604b)", color: "#fff4e8" },
  palm: { background: "linear-gradient(165deg, #10332b, #2a664d)", color: "#f0f8e8" },
  sea: { background: "linear-gradient(165deg, #0b3846, #1c6c78)", color: "#edf9f9" },
  clay: { background: "linear-gradient(165deg, #f3e4d4, #e4c5a7)", color: "#4a2314" },
};
export const STYLES = Object.keys(LOOKS) as StatusStyle[];

/** Short words are lettered large. A long text has to be easy to read instead. */
export const letteringOf = (text: string) =>
  text.length <= 45 ? "font-display text-[2.6rem] leading-snug" : text.length <= 130 ? "text-2xl leading-relaxed font-medium" : "text-lg leading-relaxed";
