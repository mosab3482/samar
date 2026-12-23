import { useEffect, useRef } from "react";

const COUNT = 11;
/** How many frames a sound takes from one lamp to the next. */
const DELAY = 3;
const MIDDLE = (COUNT - 1) / 2;

/** A string of lamps that glows with the friend's voice, from the middle outwards. Decorative. */
export function LampString({ stream, lit }: { stream: MediaStream | null; lit: boolean }) {
  const string = useRef<HTMLDivElement>(null);
  const voice = stream?.getAudioTracks()[0] ?? null;

  useEffect(() => {
    if (!lit || !voice || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lamps = [...(string.current?.querySelectorAll<HTMLElement>("[data-lamp]") ?? [])];
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    context.createMediaStreamSource(new MediaStream([voice])).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const past = new Array<number>(MIDDLE * DELAY + 1).fill(0);
    let frame = requestAnimationFrame(function glow() {
      analyser.getByteTimeDomainData(samples);
      const loudness = Math.sqrt(samples.reduce((sum, value) => sum + (value - 128) ** 2, 0) / samples.length) / 128;
      // Rises at once and falls slowly, like a lamp.
      past.unshift(Math.max(Math.min(1, loudness * 5), past[0] * 0.9));
      past.pop();
      lamps.forEach((lamp, i) => lamp.style.setProperty("--glow", past[Math.abs(i - MIDDLE) * DELAY].toFixed(3)));
      frame = requestAnimationFrame(glow);
    });
    return () => {
      cancelAnimationFrame(frame);
      void context.close();
    };
  }, [voice, lit]);

  return (
    <div ref={string} aria-hidden className="relative h-16 w-full max-w-md [direction:ltr]">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <path d="M-4 -14Q50 114 104 -14" fill="none" stroke="#7f97b5" strokeOpacity="0.55" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: COUNT }, (_, i) => {
        const x = ((i + 0.5) / COUNT) * 100;
        const s = (x + 4) / 108;
        return (
          <span key={i} data-lamp className="absolute -translate-x-1/2" style={{ left: `${x}%`, top: `${-14 + 256 * s * (1 - s)}%` }}>
            <span className="mx-auto block h-1.5 w-px bg-[#7f97b5]/60" />
            <span
              className="block h-4.5 w-3.5 rounded-t-[4px] rounded-b-full transition-colors duration-500"
              style={{
                background: lit ? "color-mix(in oklab, #fff0cc calc(var(--glow, 0) * 90%), #f0a93b)" : "#3d4f68",
                boxShadow: lit ? "0 0 calc(10px + var(--glow, 0) * 34px) calc(var(--glow, 0) * 10px) rgb(240 169 59 / calc(0.35 + var(--glow, 0) * 0.4))" : "none",
                transitionDelay: `${Math.abs(i - MIDDLE) * 70}ms`,
              }}
            />
          </span>
        );
      })}
    </div>
  );
}
