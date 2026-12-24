import type { CSSProperties } from "react";

const TIMES = {
  dusk: { far: "#4d5d78", mid: "#12233a", off: "#3d4c66", offMid: "#0b1728", lit: "#f7bd5e", dim: "#b9813a", people: "#0b1524" },
  night: { far: "#13253d", mid: "#1a3454", off: "#0c1a2d", offMid: "#12273f", lit: "#f0a93b", dim: "#b9813a", people: "#3f6a99" },
  dawn: { far: "#8896a8", mid: "#2c4766", off: "#7a889b", offMid: "#21384f", lit: "#21384f", dim: "#21384f", people: "" },
};
type Time = keyof typeof TIMES;

interface House {
  x: number;
  w: number;
  h: number;
  cols: number;
  rows: number;
  /** Windows that are lit, counted from the top left, with the order they come on. */
  lit: number[];
}

const BASE = 420;
const FAR: House[] = [
  { x: 60, w: 120, h: 250, cols: 3, rows: 5, lit: [0] },
  { x: 300, w: 110, h: 285, cols: 3, rows: 6, lit: [2, 3] },
  { x: 545, w: 130, h: 240, cols: 3, rows: 5, lit: [2] },
  { x: 770, w: 120, h: 300, cols: 3, rows: 6, lit: [1, 5] },
];
const MID: House[] = [
  { x: -20, w: 170, h: 175, cols: 4, rows: 3, lit: [1, 6] },
  { x: 150, w: 175, h: 215, cols: 4, rows: 4, lit: [2, 4, 11] },
  { x: 325, w: 260, h: 165, cols: 6, rows: 3, lit: [0, 9, 14] },
  { x: 585, w: 165, h: 225, cols: 4, rows: 4, lit: [5, 10] },
  { x: 750, w: 200, h: 180, cols: 4, rows: 3, lit: [2, 7, 8] },
];

/** A window with an arched top. */
const arch = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y + h}V${y + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${y + h}Z`;

function Row({ houses, fill, off, lit: litColor, order }: { houses: House[]; fill: string; off: string; lit: string; order: number }) {
  return houses.map((house, n) => {
    const top = BASE - house.h;
    const cell = house.w / house.cols;
    const size = Math.min(20, cell * 0.42);
    return (
      <g key={house.x}>
        <path fill={fill} d={`M${house.x} ${BASE}V${top - 8}h8v8h${house.w - 16}v-8h8V${BASE}Z`} />
        {Array.from({ length: house.cols * house.rows }, (_, i) => {
          const x = house.x + (i % house.cols) * cell + (cell - size) / 2;
          const y = top + 22 + Math.floor(i / house.cols) * 46;
          const lit = house.lit.indexOf(i);
          const style = { "--window-off": off, animation: "window-on 700ms ease-out backwards", animationDelay: `${order + n * 260 + lit * 420}ms` } as CSSProperties;
          return (
            <path key={i} d={arch(x, y, size, size * 1.45)} fill={lit >= 0 ? litColor : off} style={lit >= 0 ? style : undefined} />
          );
        })}
      </g>
    );
  });
}

const Tank = ({ x, y, fill }: { x: number; y: number; fill: string }) => (
  <path fill={fill} d={`M${x} ${y}v-9h-3v-22a4 4 0 0 1 4-4h28a4 4 0 0 1 4 4v22h-3v9h-4v-9h-22v9Z`} />
);

const Dish = ({ x, y, stroke }: { x: number; y: number; stroke: string }) => (
  <g fill="none" stroke={stroke} strokeWidth="4" strokeLinecap="round">
    <path d={`M${x} ${y}v-16`} />
    <path d={`M${x - 13} ${y - 30}a15 15 0 0 0 22 20`} />
    <path d={`M${x - 2} ${y - 20}l9 -10`} />
  </g>
);

const Person = ({ x, y, fill, flip = false }: { x: number; y: number; fill: string; flip?: boolean }) => (
  <g transform={`translate(${x} ${y})${flip ? " scale(-1 1)" : ""}`} fill={fill}>
    <circle cx="0" cy="-31" r="7" />
    <path d="M-10 0c-2-14 1-22 9-22 7 0 9 5 11 11l12 6c3 2 1 5-2 5Z" />
  </g>
);

interface Props {
  className?: string;
  time?: Time;
  lamps?: boolean;
  /** One friend is not there yet, and a cushion keeps their place. */
  placeKept?: boolean;
}

/** Roofs, with friends sitting under a string of lamps until dawn. Decorative: the caller names the scene. */
export function Rooftops({ className, time = "night", lamps: strung = true, placeKept = false }: Props) {
  const tone = TIMES[time];
  const roof = BASE - 165;
  const lamps = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const s = (i + 0.5) / 7;
    return { x: 345 + s * 220, y: roof - 82 + 4 * 24 * s * (1 - s) };
  });
  return (
    <svg viewBox="0 0 900 420" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <Row houses={FAR} fill={tone.far} off={tone.off} lit={time === "dawn" ? tone.off : tone.lit} order={900} />
      <Dish x={350} y={BASE - 285} stroke={tone.far} />
      <Tank x={600} y={BASE - 240} fill={tone.far} />
      <Row houses={MID} fill={tone.mid} off={tone.offMid} lit={tone.lit} order={200} />
      <Tank x={190} y={BASE - 215} fill={tone.mid} />
      <Dish x={700} y={BASE - 225} stroke={tone.mid} />
      {strung && <g stroke={tone.mid} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d={`M345 ${roof}v-86M565 ${roof}v-86`} />
        <path strokeWidth="2" d={`M345 ${roof - 82}Q455 ${roof - 34} 565 ${roof - 82}`} />
      </g>}
      {strung && lamps.map((lamp, i) => (
        <circle
          key={lamp.x}
          cx={lamp.x}
          cy={lamp.y + 5}
          r="5"
          fill={tone.lit}
          style={{ "--window-off": tone.offMid, animation: "window-on 400ms ease-out backwards", animationDelay: `${300 + i * 110}ms` } as CSSProperties}
        />
      ))}
      <path fill={tone.dim} d={`M${430} ${roof}l4 -13h42l4 13Z`} />
      {tone.people && (
        <>
          {placeKept
            ? <rect x="380" y={roof - 9} width="34" height="9" rx="4.5" fill={tone.lit} />
            : <Person x={398} y={roof} fill={tone.people} />}
          <Person x={512} y={roof} fill={tone.people} flip />
          <Person x={544} y={roof} fill={tone.people} flip />
        </>
      )}
    </svg>
  );
}
