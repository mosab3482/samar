import { ArrowUp, Eye, Pause, Play, Trash2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from "react";
import { toast } from "sonner";
import { useLang, useT } from "../../i18n";
import { errorText, fileUrl } from "../../lib/api";
import { cx } from "../../lib/cx";
import { QUICK_REACTIONS } from "../../lib/emoji";
import { directionOf } from "../../lib/text";
import { listTime } from "../../lib/time";
import { useMe } from "../../queries/auth";
import { useDeleteStatus, useReplyToStatus, useStatuses, useStatusViewers, useViewStatus } from "../../queries/statuses";
import type { PublicUser, Status } from "../../types";
import { Avatar } from "../ui/Avatar";
import { Cut } from "../ui/Cut";
import { LOOKS, letteringOf } from "./looks";
import { inViewingOrder } from "./order";

const HOLD = 220;
const timeFor = ({ kind, text }: Status) => (kind === "image" ? 6000 : Math.min(12_000, 3500 + text.length * 60));
const ACTION = "grid size-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/15";

/** Plays the statuses of one person after another, over the whole screen. */
export default function StatusViewer({ start, onClose }: { start: string; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const me = useMe();
  const { data } = useStatuses();
  // Looking changes who comes first, so the order is kept as it was when the viewer opened.
  const [order] = useState(() => (start === me.id ? [me.id] : inViewingOrder(data).map((friend) => friend.user.id)));
  const itemsOf = useCallback(
    (id: string): (Status & { seen?: boolean; views?: number })[] =>
      (id === me.id ? data?.mine : data?.friends.find((friend) => friend.user.id === id)?.items) ?? [],
    [data, me.id],
  );
  const firstOf = (id: string) => (itemsOf(id).find((item) => item.seen === false) ?? itemsOf(id)[0])?.id ?? "";
  const [at, setAt] = useState(() => ({ userId: start, itemId: firstOf(start) }));
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState(false);
  const [ready, setReady] = useState<string | null>(null);
  const pressedAt = useRef(0);
  const { mutate: view } = useViewStatus();
  const { mutate: remove, isPending: removing } = useDeleteStatus();

  const items = itemsOf(at.userId);
  const index = Math.max(0, items.findIndex((item) => item.id === at.itemId));
  const item = items[index];
  const own = at.userId === me.id;
  const user: PublicUser | undefined = own ? me : data?.friends.find((friend) => friend.user.id === at.userId)?.user;

  const go = (step: 1 | -1) => {
    setListing(false);
    const next = items[index + step];
    if (next) return setAt({ ...at, itemId: next.id });
    const others = step === 1 ? order.slice(order.indexOf(at.userId) + 1) : order.slice(0, order.indexOf(at.userId)).toReversed();
    const userId = others.find((id) => itemsOf(id).length);
    if (userId) setAt({ userId, itemId: firstOf(userId) });
    else if (step === 1) onClose();
  };

  // The last one was deleted or its day is over.
  const gone = !item;
  useEffect(() => {
    if (gone) onClose();
  }, [gone, onClose]);

  const unseen = item && !own && item.seen === false ? item.id : null;
  useEffect(() => {
    if (unseen) view(unseen);
  }, [unseen, view]);

  if (!item || !user) return null;

  const waiting = item.kind === "image" && ready !== item.id;
  const stopped = paused || held || busy || listing || waiting;
  const press = {
    onPointerDown: (event: PointerEvent) => {
      if (event.button) return;
      pressedAt.current = performance.now();
      setHeld(true);
    },
    onPointerUp: () => setHeld(false),
    onPointerCancel: () => setHeld(false),
    onPointerLeave: () => setHeld(false),
    onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
  };
  // Holding a finger down stops the clock. Letting go again must not also turn the page.
  const tap = (step: 1 | -1) => () => performance.now() - pressedAt.current < HOLD || !pressedAt.current ? go(step) : undefined;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLInputElement) return;
    const forward = document.documentElement.dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") go(event.key === forward ? 1 : -1);
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="animate-fade fixed inset-0 z-50 bg-[#060d18]" />
        <Dialog.Content aria-describedby={undefined} onKeyDown={onKeyDown} onOpenAutoFocus={(event) => { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); }} className="fixed inset-0 z-50 grid place-items-center outline-none sm:p-5">
          <Dialog.Title className="sr-only">{own ? t("yourStatus") : t("statusOf", { name: user.fullName })}</Dialog.Title>
          <div className="relative flex h-full w-full flex-col overflow-hidden text-white sm:aspect-9/16 sm:w-auto sm:max-w-full sm:rounded-3xl" style={item.kind === "text" ? LOOKS[item.style] : { background: "#0b1524" }}>
            <div className="absolute inset-0 grid place-items-center">
              {item.kind === "image" ? (
                <img key={item.id} src={fileUrl(item.image!.id)} alt={item.text || t("photo")} onLoad={() => setReady(item.id)} onError={() => setReady(item.id)} className="animate-fade size-full object-contain" />
              ) : (
                <p key={item.id} dir={directionOf(item.text)} className={cx("animate-arrive max-h-[70%] max-w-full overflow-y-auto px-8 text-center text-balance whitespace-pre-wrap [overflow-wrap:anywhere]", letteringOf(item.text))}>{item.text}</p>
              )}
            </div>
            <button type="button" aria-label={t("statusPrevious")} onClick={tap(-1)} {...press} className="absolute inset-y-0 start-0 w-1/3 touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-inset" />
            <button type="button" aria-label={t("statusNext")} onClick={tap(1)} {...press} className="absolute inset-y-0 end-0 w-2/3 touch-none select-none outline-none focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-inset" />

            <header className="pointer-events-none relative bg-linear-to-b from-black/60 to-transparent px-3 pt-3 pb-8 text-white">
              <div aria-hidden className="flex gap-1">
                {items.map(({ id }, i) => (
                  <span key={id} className="h-0.75 flex-1 overflow-hidden rounded-full bg-white/35">
                    {i < index && <span className="block size-full bg-white" />}
                    {i === index && <Clock key={id} length={timeFor(item)} stopped={stopped} onEnd={() => go(1)} />}
                  </span>
                ))}
              </div>
              <div className="pointer-events-auto mt-2.5 flex items-center gap-1">
                <Avatar user={user} size="sm" />
                <span className="ms-2 min-w-0 flex-1">
                  <Cut className="text-sm font-medium">{own ? t("yourStatus") : user.fullName}</Cut>
                  <time dateTime={item.createdAt} className="block text-xs text-white/80">{listTime(item.createdAt, lang)}</time>
                </span>
                <button type="button" onClick={() => setPaused(!paused)} aria-label={t(paused ? "play" : "pause")} title={t(paused ? "play" : "pause")} className={ACTION}>
                  {paused ? <Play className="size-5 fill-current" aria-hidden /> : <Pause className="size-5 fill-current" aria-hidden />}
                </button>
                {own && (
                  <button type="button" disabled={removing} onClick={() => remove(item.id, { onError: (error) => toast.error(errorText(error)) })} aria-label={t("statusDelete")} title={t("statusDelete")} className={ACTION}>
                    <Trash2 className="size-5" aria-hidden />
                  </button>
                )}
                <Dialog.Close aria-label={t("close")} title={t("close")} className={ACTION}><X className="size-5" aria-hidden /></Dialog.Close>
              </div>
            </header>

            <footer className="relative mt-auto bg-linear-to-t from-black/70 to-transparent px-3 pt-8 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              {item.kind === "image" && item.text && <p dir={directionOf(item.text)} className="pointer-events-none mb-3 px-3 text-center leading-relaxed text-white [overflow-wrap:anywhere]">{item.text}</p>}
              {own ? (
                <Viewers id={item.id} views={item.views ?? 0} open={listing} onOpen={setListing} />
              ) : (
                <Reply key={item.id} id={item.id} onBusy={setBusy} />
              )}
            </footer>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Fills up while a status is shown. For people who asked for less motion it stays still, and they turn the page. */
function Clock({ length, stopped, onEnd }: { length: number; stopped: boolean; onEnd: () => void }) {
  const bar = useRef<HTMLSpanElement>(null);
  const elapsed = useRef(0);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    if (stopped || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      // A page in the background gets no frames, and that time does not count.
      elapsed.current += Math.min(100, now - last);
      last = now;
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, elapsed.current / length)})`;
      if (elapsed.current >= length) return end.current();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [length, stopped]);
  return <span ref={bar} className="block size-full origin-left scale-x-0 bg-white motion-reduce:scale-x-100 rtl:origin-right" />;
}

function Reply({ id, onBusy }: { id: string; onBusy: (busy: boolean) => void }) {
  const t = useT();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const { mutate, isPending } = useReplyToStatus();
  const send = (content: string) =>
    content.trim() &&
    mutate({ id, content: content.trim() }, {
      onSuccess: () => {
        toast.success(t("statusReplied"));
        setText("");
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      },
      onError: (error) => toast.error(errorText(error)),
    });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(text);
  };
  return (
    <form
      onSubmit={submit}
      onFocus={() => { setOpen(true); onBusy(true); }}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setOpen(false);
        onBusy(false);
      }}
    >
      {open && !text && (
        <div className="animate-pop mb-3 flex justify-center gap-1.5">
          {QUICK_REACTIONS.map((emoji) => (
            <button key={emoji} type="button" disabled={isPending} onClick={() => send(emoji)} className="grid size-11 place-items-center rounded-full bg-black/35 text-2xl hover:bg-black/55">{emoji}</button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2">
        <input value={text} onChange={(event) => setText(event.target.value)} maxLength={1000} dir={directionOf(text)} placeholder={t("statusReply")} aria-label={t("statusReply")} className="h-11 min-w-0 flex-1 rounded-full border border-white/45 bg-black/35 px-4 text-white outline-none placeholder:text-white/80 focus:border-white" />
        <button type="submit" disabled={!text.trim() || isPending} aria-label={t("send")} title={t("send")} className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#12233a] disabled:opacity-50">
          <ArrowUp className="size-5" aria-hidden />
        </button>
      </div>
    </form>
  );
}

function Viewers({ id, views, open, onOpen }: { id: string; views: number; open: boolean; onOpen: (open: boolean) => void }) {
  const t = useT();
  const lang = useLang();
  const { data } = useStatusViewers(open ? id : null);
  return (
    <>
      {open && data && data.length > 0 && (
        <ul className="animate-pop mb-2 max-h-64 overflow-y-auto rounded-2xl bg-surface p-2 text-ink">
          {data.map(({ user, at }) => (
            <li key={user.id} className="flex items-center gap-3 px-1.5 py-1.5">
              <Avatar user={user} size="sm" />
              <span className="min-w-0 flex-1 text-sm"><Cut>{user.fullName}</Cut></span>
              <time dateTime={at} className="text-xs text-ink-3">{listTime(at, lang)}</time>
            </li>
          ))}
        </ul>
      )}
      <button type="button" disabled={!views} aria-expanded={open} onClick={() => onOpen(!open)} className="mx-auto flex min-h-11 items-center gap-2 rounded-full bg-black/35 px-4 text-sm text-white enabled:hover:bg-black/55">
        <Eye className="size-4.5" aria-hidden /> {t("statusViews", { n: views })}
      </button>
    </>
  );
}
