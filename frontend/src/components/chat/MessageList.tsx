import { ArrowDown } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useT } from "../../i18n";
import { allMessages } from "../../lib/messageCache";
import { useMessages } from "../../queries/messages";
import { useOutbox, useTyping } from "../../stores/session";
import type { Conversation, Message } from "../../types";
import { Button, Empty, Spinner } from "../ui/controls";
import { useChat } from "./context";
import { Transcript, TranscriptSkeleton } from "./Transcript";

const NOBODY: string[] = [];

interface Props {
  conversation: Conversation;
  pinnedIds: Message[];
  target: { id: string } | null;
  onReached: () => void;
}

export function MessageList({ conversation, pinnedIds, target, onReached }: Props) {
  const t = useT();
  const { myId } = useChat();
  const { data, isPending, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useMessages(conversation.id);
  const outbox = useOutbox((state) => state.items);
  const typing = (useTyping((state) => state.typing[conversation.id]) ?? NOBODY).filter((id) => id !== myId);
  const scroller = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);

  // Where reading had stopped when the chat was opened. It stays put while new messages come in.
  const [opened] = useState(() => ({
    unread: conversation.unread,
    readAt: conversation.members.find((m) => m.user.id === myId)?.readAt ?? "",
  }));

  const messages = useMemo(() => {
    const stored = allMessages(data);
    const arrived = new Set(stored.map((m) => m.clientId).filter(Boolean));
    const waiting = outbox.filter((m) => m.conversationId === conversation.id && !arrived.has(m.clientId));
    return [...stored, ...waiting];
  }, [data, outbox, conversation.id]);
  const pinned = useMemo(() => new Set(pinnedIds.map((m) => m.id)), [pinnedIds]);

  const firstNew = opened.unread
    ? messages.find((m) => m.type === "message" && m.sender.id !== myId && m.createdAt > opened.readAt)?.id
    : undefined;

  // Older messages load before the reader reaches the top.
  useEffect(() => {
    if (!top.current || !hasNextPage) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && !isFetchingNextPage && void fetchNextPage(),
      { root: scroller.current, rootMargin: "600px 0px 0px" },
    );
    observer.observe(top.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const toLatest = (behavior: ScrollBehavior = "smooth") => scroller.current?.scrollTo({ top: 0, behavior });

  // My own message always brings me back to the end.
  const lastOwn = messages.at(-1)?.delivery ? messages.at(-1)?.id : undefined;
  useEffect(() => {
    if (lastOwn) scroller.current?.scrollTo({ top: 0 });
  }, [lastOwn]);

  useLayoutEffect(() => {
    if (!target) return;
    const element = document.getElementById(`m-${target.id}`);
    if (!element) return;
    element.scrollIntoView({ block: "center" });
    element.classList.remove("animate-flash");
    void element.offsetWidth; // restarts the animation when the same message is opened twice
    element.classList.add("animate-flash");
    onReached();
  }, [target, messages, onReached]);

  if (isPending) return <TranscriptSkeleton />;
  if (isError) {
    return (
      <div className="grid flex-1 place-items-center">
        <Empty title={t("error.NETWORK")}><Button onClick={() => refetch()}>{t("retry")}</Button></Empty>
      </div>
    );
  }

  return (
    <div className="relative min-h-0 flex-1">
      {/* The reversed column keeps the end in view and holds the position when older messages load above. */}
      <div
        ref={scroller}
        onScroll={(event) => setAway(event.currentTarget.scrollTop < -400)}
        className="flex h-full flex-col-reverse overflow-x-hidden overflow-y-auto"
      >
        <div className="@container mx-auto w-full max-w-4xl px-3 pt-4 pb-3 md:px-6">
          <div ref={top} className="h-px" />
          {isFetchingNextPage && <Spinner className="py-3" />}
          {!messages.length && <div className="mx-auto w-fit rounded-3xl pictured:bg-surface"><Empty title={t("noMessages")} /></div>}
          <Transcript messages={messages} conversation={conversation} typing={typing} pinned={pinned} firstNew={firstNew} live />
        </div>
      </div>
      {away && (
        <button
          type="button"
          onClick={() => toLatest()}
          aria-label={t("jumpToLatest")}
          title={t("jumpToLatest")}
          className="animate-pop absolute end-4 bottom-3 grid size-11 place-items-center rounded-full bg-raised text-ink shadow-pop"
        >
          <ArrowDown className="size-5" aria-hidden />
          {conversation.unread > 0 && (
            <span className="absolute -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-lamp px-1 text-[0.7rem] font-semibold text-lamp-ink">{conversation.unread}</span>
          )}
        </button>
      )}
    </div>
  );
}
