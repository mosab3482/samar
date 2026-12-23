import type { StatusFeed } from "../../types";

/** Friends with something new come first, then whoever posted last. */
export const inViewingOrder = (feed: StatusFeed | undefined): StatusFeed["friends"] =>
  (feed?.friends ?? []).toSorted(
    (a, b) =>
      Number(a.items.every((item) => item.seen)) - Number(b.items.every((item) => item.seen)) ||
      (b.items.at(-1)?.createdAt ?? "").localeCompare(a.items.at(-1)?.createdAt ?? ""),
  );
