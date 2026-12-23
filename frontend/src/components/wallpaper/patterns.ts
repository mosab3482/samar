import type { Key } from "../../i18n";

/** One tile of a repeating pattern. Only its shape counts: the page paints it in the colours of the palette. */
interface Pattern {
  name: Key;
  width: number;
  height: number;
  shapes: string;
  /** How strongly it shows, from 0 to 1. Filled shapes need less than lines. */
  strength: number;
}

const line = (d: string, width = 1.6) => `<path d="${d}" fill="none" stroke="#000" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const solid = (d: string) => `<path d="${d}"/>`;
const placed = (x: number, y: number, turn: number, shapes: string) => `<g transform="translate(${x} ${y}) rotate(${turn})">${shapes}</g>`;

/** The outline of two squares laid over each other. Its points touch the next star, and crosses appear between. */
function star(center: number, radius: number) {
  const inner = (radius * Math.SQRT1_2) / Math.cos(Math.PI / 8);
  const points = Array.from({ length: 16 }, (_, i) => {
    const r = i % 2 ? inner : radius;
    const angle = (i * Math.PI) / 8;
    return `${(center + r * Math.cos(angle)).toFixed(2)} ${(center + r * Math.sin(angle)).toFixed(2)}`;
  });
  return `M${points.join("L")}Z`;
}

const window = (x: number, y: number) => `M${x} ${y + 30}v-20a10 10 0 0 1 20 0v20Z`;

const GLASS = line("M-9 -14h18c1 9 -5 11 -5 16s5 6 4 14h-16c-1 -8 4 -9 4 -14s-6 -7 -5 -16Z") + line("M-14 20h28M-7 -6h14");
const LANTERN = line("M0 -26v7M-6 -19h12l4 7h-20ZM-9 -12l-3 20 6 8h12l6 -8 -3 -20M-6 16v5h12v-5M0 -8c5 6 5 12 0 15 -5 -3 -5 -9 0 -15Z");
const MOON = line("M7 -16a17 17 0 1 0 9 25a14 14 0 1 1 -9 -25Z");
const DIE = line("M-12 -12h24v24h-24Z") + solid("M-7 -5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M3 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0");
const OUD = line("M0 -4c10 0 14 9 14 15s-6 13 -14 13 -14 -7 -14 -13 4 -15 14 -15ZM-2 -4v-22M2 -4v-22M-2 -26l-5 -8 4 -2 5 10M-4 18h8") + line("M-4 9a4 4 0 1 0 8 0a4 4 0 1 0 -8 0");
const POT = line("M-8 -10c-6 6 -9 12 -9 18 0 5 4 9 9 9h14c5 0 9 -4 9 -9 0 -6 -3 -12 -9 -18ZM-8 -10l2 -6h10l2 6M-1 -16v-6M13 -4c10 -2 13 6 4 14M-15 0c-7 -1 -8 -8 -12 -9");
const DATES = line("M0 -18c-2 8 -8 12 -10 20M0 -18c2 8 6 12 8 20M0 -18v16") + solid("M-14 6c0 -5 8 -5 8 0v5c0 5 -8 5 -8 0ZM-4 2c0 -5 8 -5 8 0v5c0 5 -8 5 -8 0ZM5 6c0 -5 8 -5 8 0v5c0 5 -8 5 -8 0Z");
const TALK = line("M-15 -11h30v18h-17l-7 7v-7h-6Z") + solid("M-8 -2a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M-2 -2a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M4 -2a2 2 0 1 0 4 0a2 2 0 1 0 -4 0");
const SPARK = solid("M0 -7l1.6 5.4L7 0l-5.4 1.6L0 7l-1.6 -5.4L-7 0l5.4 -1.6Z");

export const PATTERNS = {
  stars: { name: "wStars", width: 88, height: 88, strength: 0.08, shapes: line(star(44, 44), 1.8) + line(star(44, 20), 1.4) },
  sadu: {
    name: "wSadu", width: 48, height: 124, strength: 0.05,
    shapes:
      solid("M0 0h48v3H0ZM0 7h48v2H0Z") +
      solid("M0 34L12 14L24 34ZM24 34L36 14L48 34Z") +
      solid("M0 39h48v2H0ZM0 45h48v3H0Z") +
      solid("M24 53l15 17l-15 17l-15 -17ZM0 58l8 12l-8 12ZM48 58l-8 12l8 12Z") +
      `<path d="M24 61l8 9l-8 9l-8 -9Z" fill="#fff"/>` +
      solid("M0 92h48v3H0ZM0 99h48v2H0Z") +
      solid("M4 106h8v8h-8ZM20 106h8v8h-8ZM36 106h8v8h-8Z"),
  },
  gathering: {
    name: "wGathering", width: 280, height: 280, strength: 0.09,
    shapes:
      placed(42, 44, -8, GLASS) + placed(130, 36, 6, LANTERN) + placed(226, 52, 0, MOON) +
      placed(82, 118, 14, DIE) + placed(172, 124, 24, OUD) + placed(250, 146, -6, TALK) +
      placed(36, 196, 4, POT) + placed(124, 212, -10, DATES) + placed(208, 230, 10, GLASS) +
      placed(88, 72, 0, SPARK) + placed(182, 76, 0, SPARK) + placed(24, 120, 0, SPARK) + placed(80, 252, 0, SPARK) + placed(262, 206, 0, SPARK) + placed(160, 264, 0, SPARK),
  },
  waves: { name: "wWaves", width: 96, height: 40, strength: 0.08, shapes: line("M-24 10q12 -12 24 0t24 0t24 0t24 0t24 0") + line("M-36 30q12 -12 24 0t24 0t24 0t24 0t24 0t24 0") },
  windows: { name: "wWindows", width: 88, height: 112, strength: 0.06, shapes: line(window(12, 12)) + solid(window(56, 12)) + solid(window(34, 68)) + line(window(-10, 68)) + line(window(78, 68)) },
  weave: {
    name: "wWeave", width: 64, height: 32, strength: 0.045,
    shapes: [-32, 0, 32].map((y) => solid(`M1 ${y + 1}L31 ${y + 31}V${y + 45}L1 ${y + 15}ZM63 ${y + 17}L33 ${y + 47}V${y + 61}L63 ${y + 31}Z`)).join(""),
  },
} satisfies Record<string, Pattern>;

export type PatternId = keyof typeof PATTERNS;

/** The tile as a mask. White parts are cut out of what lies below them. */
export function maskOf({ width, height, shapes }: Omit<Pattern, "strength">): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${shapes}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
