import { Phone, PhoneMissed, Video, type LucideIcon } from "lucide-react";
import { useLang, useT } from "../../i18n";
import { cx } from "../../lib/cx";
import { callText } from "../../lib/text";
import { clock, duration } from "../../lib/time";
import type { Message } from "../../types";
import { useChat } from "./context";

/** What became of a call. Anyone can call back from here. */
export function CallLine({ message }: { message: Message }) {
  const t = useT();
  const lang = useLang();
  const { myId, call } = useChat();
  const { kind, outcome, seconds } = message.call!;
  const missed = outcome === "missed" && message.sender.id !== myId;
  const Icon: LucideIcon = missed ? PhoneMissed : kind === "video" ? Video : Phone;
  return (
    <div className="mx-auto my-3 flex w-fit max-w-full items-center gap-3 rounded-full bg-surface py-1.5 ps-1.5 pe-4 text-sm">
      <span className={cx("grid size-9 shrink-0 place-items-center rounded-full", missed ? "bg-danger-soft text-danger" : "bg-brand-soft text-ink-2")}>
        <Icon className="size-4.5" aria-hidden />
      </span>
      <span className="min-w-0 leading-snug">
        <span className="block truncate font-medium">{callText(message, myId, t)}</span>
        <span className="block text-xs text-ink-3">
          {outcome === "answered" && <><bdi>{duration(seconds)}</bdi> · </>}
          <time dateTime={message.createdAt}>{clock(message.createdAt, lang)}</time>
        </span>
      </span>
      {call && (
        <button type="button" onClick={() => call(kind)} aria-label={t(kind === "video" ? "videoCall" : "voiceCall")} className="-me-2 min-h-9 rounded-full px-3 font-medium text-lamp-text hover:bg-brand-soft">
          {t("callAgain")}
        </button>
      )}
    </div>
  );
}
