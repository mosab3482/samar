import { useDeferredValue, useState } from "react";
import { useLang, useT } from "../../i18n";
import { listTime } from "../../lib/time";
import { useSearch } from "../../queries/conversations";
import type { Conversation } from "../../types";
import { Empty, Spinner } from "../ui/controls";
import { useChat } from "./context";
import { Highlight } from "./ConversationList";
import { coversChat } from "../../lib/layout";
import { SidePanel } from "./SidePanel";
import { Cut } from "../ui/Cut";

export function SearchPanel({ conversation, onClose }: { conversation: Conversation; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { jumpTo, myId } = useChat();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim());
  const { data: messages, isPending } = useSearch(q, conversation.id);

  const open = (id: string) => {
    jumpTo(id);
    if (coversChat()) onClose();
  };

  return (
    <SidePanel title={t("searchInChat")} onClose={onClose}>
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("search")}
        aria-label={t("searchInChat")}
        className="mt-1 mb-3 h-11 w-full rounded-xl bg-canvas px-3.5 text-sm outline-none focus:ring-2 focus:ring-lamp/60"
      />
      {q && isPending && <Spinner className="py-8" />}
      {q && messages?.length === 0 && <Empty title={t("noResults", { q })} />}
      <ul className="-mx-2">
        {q && messages?.map((message) => (
          <li key={message.id}>
            <button type="button" onClick={() => open(message.id)} className="block w-full rounded-2xl px-2.5 py-2.5 text-start hover:bg-brand-soft/60">
              <span className="flex items-baseline justify-between gap-2">
                <Cut className="text-sm font-medium">{message.sender.id === myId ? t("you") : message.sender.fullName}</Cut>
                <time dateTime={message.createdAt} className="shrink-0 text-xs text-ink-3">{listTime(message.createdAt, lang)}</time>
              </span>
              <span className="mt-0.5 line-clamp-2 text-[0.83rem] leading-relaxed text-ink-2"><Highlight text={message.content} q={q} /></span>
            </button>
          </li>
        ))}
      </ul>
    </SidePanel>
  );
}
