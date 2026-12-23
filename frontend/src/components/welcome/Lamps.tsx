import type { CSSProperties } from "react";
import { cx } from "../../lib/cx";
import { TRAVEL } from "./localChat";

interface Props {
  count: number;
  /** Changes with every message that crosses. */
  pass?: { key: number; leftward: boolean } | null;
  className?: string;
}

/** A string of lamps between two screens. Its light carries each message across. Decorative. */
export function Lamps({ count, pass, className }: Props) {
  return (
    <div aria-hidden className={cx("pointer-events-none", className)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <path d="M0 0Q50 200 100 0" fill="none" stroke="#0b1524" strokeOpacity="0.75" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: count }, (_, i) => {
        const s = (i + 0.5) / count;
        const order = pass?.leftward ? count - 1 - i : i;
        return (
          <span key={i} className="absolute -ms-1.25 [direction:ltr]" style={{ left: `${s * 100}%`, top: `${400 * s * (1 - s)}%`, marginLeft: -5 }}>
            <span className="mx-auto block h-1.5 w-px bg-[#0b1524]" />
            <span
              key={pass?.key ?? "still"}
              className="block h-3.5 w-2.5 rounded-t-[3px] rounded-b-full bg-lamp"
              style={
                pass
                  ? { animation: "lamp-pass 260ms ease-out backwards", animationDelay: `${(order / count) * TRAVEL}ms` }
                  : ({ "--unlit": "#5b5a55", animation: "lamp-on 500ms ease-out backwards", animationDelay: `${300 + i * 90}ms` } as CSSProperties)
              }
            />
          </span>
        );
      })}
    </div>
  );
}
