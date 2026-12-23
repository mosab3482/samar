import type { ReactNode } from "react";
import { cx } from "../../lib/cx";

/** A ring with one part for each status. Parts that are still lit have not been seen. */
export function StatusRing({ seen, children }: { seen: boolean[]; children: ReactNode }) {
  const part = 100 / Math.max(1, seen.length);
  const gap = seen.length > 1 ? Math.min(3, part * 0.3) : 0;
  return (
    <span className="relative grid size-15 place-items-center">
      <svg viewBox="0 0 60 60" className="absolute inset-0 size-full -rotate-90 rtl:-scale-x-100 rtl:rotate-90" fill="none" strokeWidth="2.5" aria-hidden>
        {seen.map((done, i) => (
          <circle key={i} cx="30" cy="30" r="28.5" pathLength={100} strokeDasharray={`${part - gap} ${100 - part + gap}`} strokeDashoffset={-i * part} className={cx("transition-colors", done ? "stroke-ink-3/40" : "stroke-lamp")} />
        ))}
      </svg>
      {children}
    </span>
  );
}
