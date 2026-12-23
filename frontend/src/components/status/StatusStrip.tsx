import { Plus } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { useT } from "../../i18n";
import { cx } from "../../lib/cx";
import { useMe } from "../../queries/auth";
import { useStatuses } from "../../queries/statuses";
import type { PublicUser } from "../../types";
import { Avatar } from "../ui/Avatar";
import { inViewingOrder } from "./order";
import { StatusRing } from "./StatusRing";

const StatusViewer = lazy(() => import("./StatusViewer"));
const StatusComposer = lazy(() => import("./StatusComposer"));

/** Friends with something to show today, above the chats. */
export function StatusStrip() {
  const t = useT();
  const me = useMe();
  const { data } = useStatuses();
  const [watching, setWatching] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const mine = data?.mine ?? [];
  const compose = () => setWriting(true);

  return (
    <section aria-label={t("statuses")} className="flex shrink-0 gap-0.5 overflow-x-auto px-2.5 pt-0.5 pb-3 [scrollbar-width:none]">
      <div className="relative">
        <Person user={me} name={t("myStatus")} label={t(mine.length ? "yourStatus" : "addStatus")} seen={mine.map(() => false)} onOpen={() => (mine.length ? setWatching(me.id) : compose())} />
        <button
          type="button"
          onClick={compose}
          aria-label={t("addStatus")}
          title={t("addStatus")}
          tabIndex={mine.length ? 0 : -1}
          className="absolute end-1 top-9 grid size-6 place-items-center rounded-full border-2 border-surface bg-lamp text-lamp-ink before:absolute before:-inset-2"
        >
          <Plus className="size-3.5" strokeWidth={3} aria-hidden />
        </button>
      </div>
      {inViewingOrder(data).map(({ user, items }) => (
        <Person key={user.id} user={user} name={user.fullName.split(" ")[0]} label={t("statusOf", { name: user.fullName })} seen={items.map((item) => item.seen)} onOpen={() => setWatching(user.id)} />
      ))}
      <Suspense>
        {watching && <StatusViewer start={watching} onClose={() => setWatching(null)} />}
        {writing && <StatusComposer onClose={() => setWriting(false)} />}
      </Suspense>
    </section>
  );
}

function Person({ user, name, label, seen, onOpen }: { user: PublicUser; name: string; label: string; seen: boolean[]; onOpen: () => void }) {
  const fresh = seen.includes(false);
  return (
    <button type="button" onClick={onOpen} aria-label={label} className="flex w-17.5 flex-col items-center gap-1 rounded-2xl py-1 hover:bg-brand-soft/50">
      <StatusRing seen={seen}><Avatar user={user} /></StatusRing>
      <span dir="auto" className={cx("max-w-full truncate px-1 text-[0.72rem]", fresh ? "text-ink" : "text-ink-3")}>{name}</span>
    </button>
  );
}
