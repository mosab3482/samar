import { Check, CheckCheck, CircleAlert, Clock } from "lucide-react";
import { useT } from "../../i18n";
import { readersOf } from "../../lib/messageCache";
import type { Conversation, Message } from "../../types";
import { cx } from "../../lib/cx";

/** Sending, sent, read, or failed. `onMine` picks colours that stand out on the sender's bubble. */
export function Ticks({ message, conversation, onMine }: { message: Message; conversation: Conversation; onMine?: boolean }) {
  const t = useT();
  if (message.delivery === "failed") return <CircleAlert className="size-4 shrink-0" aria-label={t("notSent")} />;
  if (message.delivery === "sending") return <Clock className="size-3.5 shrink-0" aria-label={t("sending")} />;
  const readers = readersOf(message, conversation);
  if (!readers) return <Check className="size-4 shrink-0" aria-label={t("sent")} />;
  const label = conversation.type === "group" ? t("readBy", { n: readers }) : t("read");
  return <CheckCheck className={cx("size-4 shrink-0", onMine ? "text-mine-accent" : "text-lamp-text")} aria-label={label} />;
}
