import { cx } from "../../lib/cx";
import { directionOf } from "../../lib/text";

/**
 * One line of someone's text, shortened at the end of its own language. Left to the page's direction, an
 * Arabic name in the English interface would lose its first words instead of its last.
 */
export const Cut = ({ children, className }: { children: string; className?: string }) => (
  <span dir={directionOf(children)} className={cx("block w-fit max-w-full truncate", className)}>{children}</span>
);
