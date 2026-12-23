import type { ReactNode } from "react";
import type { Key } from "../../i18n";
import { Rooftops } from "../brand/Rooftops";

/** Landscapes drawn in code: sharp at any size, and no pictures to download. All of them are decorative. */

const Scene = ({ sky, children }: { sky: string; children: ReactNode }) => (
  <div className="absolute inset-0 overflow-hidden" style={{ background: sky }}>{children}</div>
);

/** What stands on the horizon. It keeps its shape and its height, and is cut at the sides. */
const Ground = ({ height, share, children }: { height: number; share: number; children: ReactNode }) => (
  <svg viewBox={`0 0 1200 ${height}`} preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 w-full" style={{ height: `${share}%` }} aria-hidden>
    {children}
  </svg>
);

/** The same "random" numbers on every visit. */
function numbers(seed: number) {
  let state = seed;
  return () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
}

const scatter = (seed: number, count: number, large: number) => {
  const next = numbers(seed);
  return Array.from({ length: count }, (_, i) => ({ x: next() * 1200, y: next() * 900, r: i < large ? 2 + next() : 0.7 + next() * 0.8, light: 0.35 + next() * 0.6 }));
};

function Stars({ seed, count, large = 4, color = "#f5f9fd", share = 70 }: { seed: number; count: number; large?: number; color?: string; share?: number }) {
  return (
    <svg viewBox="0 0 1200 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-x-0 top-0 w-full" style={{ height: `${share}%` }} fill={color} aria-hidden>
      {scatter(seed, count, large).map(({ x, y, r, light }, i) => <circle key={i} cx={x.toFixed(1)} cy={y.toFixed(1)} r={r.toFixed(2)} opacity={(light * (1 - y / 1100)).toFixed(2)} />)}
    </svg>
  );
}

/** A mountain ridge from left to right. */
function ridge(seed: number, base: number, rise: number, step: number, bottom: number) {
  const next = numbers(seed);
  let path = `M-20 ${bottom}V${base}`;
  for (let x = 0, up = true; x <= 1220; x += step * (0.7 + next() * 0.6), up = !up) path += `L${x.toFixed(0)} ${(base - (up ? rise * (0.45 + next() * 0.55) : rise * next() * 0.35)).toFixed(0)}`;
  return `${path}L1240 ${base}V${bottom}Z`;
}

const Roof = () => (
  <Scene sky="linear-gradient(#0b1524, #17345a 60%, #2c4c70)">
    <Stars seed={7} count={70} />
    <Rooftops className="absolute inset-x-0 bottom-0 h-[46%] w-full" />
  </Scene>
);

const Dunes = () => (
  <Scene sky="linear-gradient(#2d2747 0%, #6f4560 32%, #c9735a 54%, #f0b46f 70%)">
    <Stars seed={21} count={34} large={2} share={34} />
    <Ground height={520} share={62}>
      <circle cx="730" cy="120" r="62" fill="#ffe2a8" />
      <path fill="#b9694f" d="M-10 210C170 120 300 130 470 190S820 260 960 180 1130 150 1210 170V520H-10Z" />
      <path fill="#d58a5c" d="M470 190C640 252 820 260 960 180 900 270 700 300 560 300 520 270 500 230 470 190Z" />
      <path fill="#8d4a45" d="M-10 330C140 300 260 220 420 250S700 390 880 370 1110 270 1210 290V520H-10Z" />
      <path fill="#b0624c" d="M420 250C560 276 700 390 880 370 800 430 600 440 500 420 440 380 450 300 420 250Z" />
      <path fill="#5b2f3a" d="M-10 420C180 370 330 400 520 440S940 460 1210 390V520H-10Z" />
      <path fill="#3c2030" d="M560 424l52 -52 58 52ZM604 380l8 -12 5 12Z" />
      <path fill="#ffcf7a" d="M604 424l8 -30 12 30Z" />
      <path fill="#f7a14a" d="M700 428c-7 -8 1 -14 2 -22 7 7 12 14 6 22Z" />
      <g fill="#3c2030"><circle cx="728" cy="406" r="5" /><path d="M720 429c-1 -12 1 -18 8 -18s9 7 16 18Z" /><circle cx="680" cy="407" r="5" /><path d="M688 429c1 -12 -1 -17 -8 -17s-9 7 -13 17Z" /></g>
    </Ground>
  </Scene>
);

const Dhow = () => (
  <Scene sky="linear-gradient(#081a2a 0%, #0f3346 45%, #2d6673 68%, #6fa09a 74%)">
    <Stars seed={43} count={60} share={60} />
    <Ground height={420} share={56}>
      <circle cx="455" cy="40" r="36" fill="#f6edcf" />
      <path fill="#0d3a4a" d="M-10 170H1210V420H-10Z" />
      <g stroke="#f6edcf" strokeLinecap="round" strokeWidth="4">
        <path opacity="0.75" d="M420 184h70M436 200h60M408 218h52M440 238h54" />
        <path opacity="0.4" d="M400 262h58M446 290h66M418 324h50M440 362h40" />
      </g>
      <g stroke="#1d5767" strokeLinecap="round" strokeWidth="4"><path d="M80 210h90M230 250h70M960 200h110M1040 256h80M180 330h120M840 340h140M620 380h90M60 388h70M1080 372h60" /></g>
      <path fill="#0a1d2b" d="M612 176c60 14 170 14 226 -10l22 -18c-6 34 -28 58 -56 62H664c-28 -2 -46 -16 -52 -34Z" />
      <path stroke="#0a1d2b" strokeWidth="6" strokeLinecap="round" d="M724 178V4M640 118L812 -34" />
      <path fill="#d9b98a" d="M806 -26C828 60 812 122 770 160 736 150 690 136 650 116 716 82 770 32 806 -26Z" />
      <path fill="#b8935f" d="M806 -26C828 60 812 122 770 160L758 156C798 110 812 50 806 -26Z" />
      <circle cx="846" cy="142" r="6" fill="#f7bd5e" />
      <path stroke="#f7bd5e" strokeWidth="4" strokeLinecap="round" opacity="0.6" d="M838 226h18M842 244h14" />
      <path stroke="#0a1d2b" strokeWidth="5" strokeLinecap="round" opacity="0.5" d="M660 224h120M690 240h80" />
    </Ground>
  </Scene>
);

const RIDGES = [
  { fill: "#a88fa3", d: ridge(11, 300, 230, 150, 620) },
  { fill: "#7a6d8d", d: ridge(29, 380, 220, 120, 620) },
  { fill: "#4f5277", d: ridge(5, 460, 190, 105, 620) },
  { fill: "#2a3557", d: ridge(83, 550, 160, 80, 620) },
];
const Mountains = () => (
  <Scene sky="linear-gradient(#56658f 0%, #a48aa4 34%, #eaae97 56%, #fbdcb0 74%)">
    <Ground height={620} share={72}>
      <circle cx="560" cy="170" r="54" fill="#fff0cc" />
      {RIDGES.map(({ fill, d }) => <path key={fill} fill={fill} d={d} />)}
    </Ground>
  </Scene>
);

const FRONDS: [number, number][] = [[-150, 34], [-138, -22], [-96, -66], [-40, -88], [30, -90], [88, -70], [134, -26], [150, 30], [-112, 78], [112, 76]];
const Palm = ({ x, y, size, fill, lean = 0 }: { x: number; y: number; size: number; fill: string; lean?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`} fill={fill}>
    <path d={`M-9 0C-6 -110 ${lean - 10} -220 ${lean - 5} -300H${lean + 6}C${lean + 2} -210 8 -110 12 0Z`} />
    <g transform={`translate(${lean} -300)`}>
      {FRONDS.map(([dx, dy]) => <path key={`${dx}`} d={`M0 0Q${dx * 0.55} ${dy - 46} ${dx} ${dy}Q${dx * 0.55} ${dy - 14} 0 9Z`} />)}
      <path d="M-14 6c-10 8 -12 26 -5 32 9 -4 11 -20 5 -32ZM12 6c10 8 12 26 5 32 -9 -4 -11 -20 -5 -32Z" />
    </g>
  </g>
);
const Oasis = () => (
  <Scene sky="linear-gradient(#0f3a40 0%, #2f6f63 34%, #c0a45a 58%, #f4cc7c 72%)">
    <Stars seed={61} count={22} large={2} share={30} />
    <Ground height={560} share={70}>
      <circle cx="640" cy="300" r="70" fill="#fff0bd" />
      <path fill="#5c7a4c" d="M-10 372C200 330 380 350 600 360S1000 330 1210 366V560H-10Z" />
      <Palm x={250} y={400} size={0.72} fill="#33573f" lean={-26} />
      <Palm x={980} y={396} size={0.66} fill="#33573f" lean={22} />
      <path fill="#23473a" d="M-10 420C240 380 420 400 640 406S1000 384 1210 416V560H-10Z" />
      <path fill="#e9c072" d="M430 462c90 -26 300 -28 400 -2 40 12 30 34 -20 44 -100 18 -270 18 -360 2 -50 -10 -58 -32 -20 -44Z" />
      <path fill="#fff0bd" d="M570 470h140l-10 9h-120ZM590 488h100l-8 7h-84Z" />
      <Palm x={410} y={470} size={1.06} fill="#112c28" lean={34} />
      <Palm x={850} y={476} size={0.94} fill="#112c28" lean={-30} />
      <path fill="#112c28" d="M-10 520C200 486 330 500 440 520S900 530 1210 496V560H-10Z" />
    </Ground>
  </Scene>
);

const HUNG = [
  { x: 330, y: 210, size: 0.9, light: "#f7b955" }, { x: 480, y: 360, size: 1.15, light: "#f08a5a" }, { x: 640, y: 170, size: 1, light: "#ffd98a" },
  { x: 780, y: 320, size: 0.95, light: "#f7b955" }, { x: 910, y: 200, size: 0.8, light: "#7fc4b8" }, { x: 170, y: 330, size: 0.8, light: "#7fc4b8" }, { x: 1060, y: 330, size: 1, light: "#f08a5a" },
];
const Lanterns = () => (
  <Scene sky="radial-gradient(120% 90% at 50% 25%, #55304f 0%, #2f1d3e 48%, #170f26 100%)">
    <svg viewBox="0 0 1200 900" preserveAspectRatio="xMidYMin slice" className="absolute inset-0 size-full" aria-hidden>
      {HUNG.map(({ x, y, size, light }) => (
        <g key={x}>
          <path stroke="#0d0816" strokeWidth="3" d={`M${x} 0V${y}`} />
          <g transform={`translate(${x} ${y}) scale(${size})`}>
            <circle cy="70" r="112" fill={light} opacity="0.07" />
            <circle cy="70" r="76" fill={light} opacity="0.1" />
            <path fill="#0d0816" d="M-7 0a7 7 0 1 1 14 0a7 7 0 1 1 -14 0M-6 8h12l5 10h-22ZM-14 18h28c14 6 20 14 22 24h-72c2 -10 8 -18 22 -24Z" />
            <path fill={light} d="M-34 46h68l-8 56h-52Z" />
            <path fill="#fff6dd" opacity="0.75" d="M0 58c12 12 12 28 0 36 -12 -8 -12 -24 0 -36Z" />
            <path fill="none" stroke="#0d0816" strokeWidth="4" d="M-34 46h68l-8 56h-52ZM-12 46l3 56M12 46l-3 56" />
            <path fill="#0d0816" d="M-30 102h60l6 10h-72ZM-16 112h32l-6 12h-20Z" />
          </g>
        </g>
      ))}
    </svg>
  </Scene>
);

const nextDrop = numbers(97);
const DROPS = Array.from({ length: 90 }, () => {
  const [x, y, length] = [nextDrop() * 1200, nextDrop() * 900, 14 + nextDrop() * 44];
  return `M${x.toFixed(0)} ${y.toFixed(0)}v${length.toFixed(0)}`;
}).join("");
const LIGHTS = [
  [140, 640, 70, "#e9a75a"], [300, 720, 96, "#c9634f"], [420, 610, 54, "#6fa9a4"], [540, 760, 110, "#e9a75a"], [660, 640, 66, "#f4d9a0"],
  [780, 730, 90, "#5c86b8"], [900, 620, 58, "#e9a75a"], [1040, 710, 100, "#b0596a"], [220, 520, 34, "#f4d9a0"], [600, 540, 38, "#5c86b8"], [840, 520, 30, "#f4d9a0"], [1110, 540, 44, "#6fa9a4"], [40, 760, 84, "#5c86b8"],
] as const;
const Rain = () => (
  <Scene sky="linear-gradient(#0e1720 0%, #1a2935 52%, #2b3b46 100%)">
    <svg viewBox="0 0 1200 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden>
      {LIGHTS.map(([x, y, r, fill]) => <circle key={x} cx={x} cy={y} r={r} fill={fill} opacity="0.3" />)}
      <path d={DROPS} stroke="#dbe7ee" strokeWidth="2.5" strokeLinecap="round" opacity="0.28" />
    </svg>
  </Scene>
);

const Galaxy = () => (
  <Scene sky="linear-gradient(#050a18 0%, #0d1836 60%, #26305a 100%)">
    <div className="absolute -inset-[20%]" style={{ background: "radial-gradient(60% 14% at 50% 50%, #b9a2d655, #6d6bb03d 45%, transparent 72%), radial-gradient(34% 6% at 56% 49%, #f7dcc04d, transparent 75%)", transform: "rotate(-38deg)" }} />
    <Stars seed={17} count={210} large={9} share={92} />
    <Ground height={220} share={22}>
      <path fill="#0a1024" d="M-10 120C160 70 320 60 480 96S820 140 960 96 1130 70 1210 88V220H-10Z" />
      <path fill="#1c2546" d="M566 112l46 -44 50 46Z" />
      <path fill="#f7bd5e" d="M604 113l8 -28 12 28Z" />
    </Ground>
  </Scene>
);

export const SCENES = {
  roof: { name: "wRoof", Picture: Roof },
  dunes: { name: "wDunes", Picture: Dunes },
  dhow: { name: "wDhow", Picture: Dhow },
  mountains: { name: "wMountains", Picture: Mountains },
  oasis: { name: "wOasis", Picture: Oasis },
  lanterns: { name: "wLanterns", Picture: Lanterns },
  rain: { name: "wRain", Picture: Rain },
  galaxy: { name: "wGalaxy", Picture: Galaxy },
} satisfies Record<string, { name: Key; Picture: () => ReactNode }>;

export type SceneId = keyof typeof SCENES;
