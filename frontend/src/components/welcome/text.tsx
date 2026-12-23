import type { ReactNode } from "react";
import { cx } from "../../lib/cx";

interface Props {
  children: ReactNode;
  className?: string;
}

export const Heading = ({ children, className, as: Tag = "h2" }: Props & { as?: "h2" | "h3" }) => (
  <Tag className={cx("font-display text-[clamp(2.5rem,5.2vw,4.5rem)] leading-[1.18] text-balance", className)}>{children}</Tag>
);

export const Body = ({ children, className }: Props) => (
  <p className={cx("max-w-[56ch] text-[1.08rem] leading-[1.85] text-ink-2", className)}>{children}</p>
);
