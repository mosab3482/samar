import { Archive, ArchiveRestore, Bell, BellOff, Pin, PinOff, Search, UserPlus, UsersRound, X } from "lucide-react";
import { ContextMenu } from "radix-ui";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { useLang, useT, type Key } from "../../i18n";
import { previewText, titleOf } from "../../lib/text";
import { listTime } from "../../lib/time";
import { useMe } from "../../queries/auth";
import { useConversations, useConversationSettings, useSearch } from "../../queries/conversations";
import { useDrafts, useTyping } from "../../stores/session";
import type { Conversation } from "../../types";
import { ConversationAvatar } from "../ui/Avatar";
import { errorText } from "../../lib/api";
import { cx } from "../../lib/cx";
import { Empty, IconButton } from "../ui/controls";
import { MENU, MENU_ITEM } from "../ui/overlays";
import { StatusStrip } from "../status/StatusStrip";
import { Ticks } from "./Ticks";
import { NewGroupDialog } from "../groups/GroupDialogs";
import { Cut } from "../ui/Cut";

type Filter = "filterAll" | "filterUnread" | "filterGroups" | "filterArchived";

const FILTERS: Record<Filter, (c: Conversation) => boolean> = {
  filterAll: (c) => !c.archived,
  filterUnread: (c) => !c.archived && c.unread > 0,
  filterGroups: (c) => !c.archived && c.type === "group",
  filterArchived: (c) => c.archived,
};

const SHORTCUT = /mac|iphone|ipad/i.test(navigator.userAgent) ? "⌘K" : "Ctrl K";

const matches = (conversation: Conversation, q: string) =>
  `${titleOf(conversation)} ${conversation.peer?.username ?? ""}`.toLowerCase().includes(q.toLowerCase());

export function ConversationList({ className, openId }: { className?: string; openId?: string }) {
  const t = useT();
  const { data: conversations, isPending } = useConversations();
  const [filter, setFilter] = useState<Filter>("filterAll");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const q = useDeferredValue(query.trim());

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", focus);
    return () => window.removeEventListener("keydown", focus);
  }, []);

  const shown = (conversations ?? []).filter((c) => (q ? matches(c, q) : FILTERS[filter](c)));

  return (
    <aside className={cx("flex min-h-0 shrink-0 flex-col border-line bg-surface md:border-e", className)} aria-label={t("chats")}>
      <header className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
        <h1 className="text-2xl font-semibold">{t("chats")}</h1>
        <div className="-me-1.5 flex">
          <Link
            to="/friends"
            aria-label={t("addFriend")}
            title={t("addFriend")}
            className="grid size-10 place-items-center rounded-xl text-ink-2 hover:bg-brand-soft hover:text-ink"
          >
            <UserPlus className="size-5" aria-hidden />
          </Link>
          <IconButton icon={UsersRound} label={t("newGroup")} onClick={() => setCreating(true)} />
        </div>
      </header>

      <div className="relative mx-4 mb-3">
        <Search className="pointer-events-none absolute inset-y-0 start-3.5 my-auto size-4.5 text-ink-3" aria-hidden />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.key === "Escape" && setQuery("")}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchPlaceholder")}
          className="h-11 w-full rounded-xl bg-canvas ps-10.5 pe-10 text-sm lg:placeholder-shown:pe-17 outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-lamp/60 [&::-webkit-search-cancel-button]:hidden"
        />
        {!query && (
          <kbd className="pointer-events-none absolute inset-y-0 end-3 my-auto h-fit rounded-md border border-line px-1.5 py-0.5 font-sans text-[0.7rem] text-ink-3 max-lg:hidden">
            <bdi>{SHORTCUT}</bdi>
          </kbd>
        )}
        {query && (
          <button type="button" onClick={() => setQuery("")} aria-label={t("close")} className="absolute inset-y-0 end-0 grid w-10 place-items-center text-ink-3 hover:text-ink">
            <X className="size-4.5" aria-hidden />
          </button>
        )}
      </div>

      {!q && <StatusStrip />}
      {!q && (
        <div role="group" aria-label={t("chats")} className="flex gap-1.5 overflow-x-auto px-4 pb-3 [scrollbar-width:none]">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={cx(
                "min-h-8.5 shrink-0 rounded-full px-3 text-[0.8rem] transition-colors",
                filter === key ? "bg-brand font-medium text-brand-ink" : "bg-brand-soft/60 text-ink-2 hover:bg-brand-soft hover:text-ink",
              )}
            >
              {t(key as Key)}
            </button>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {isPending ? (
          <Skeleton />
        ) : (
          <>
            <ul>
              {shown.map((conversation) => (
                <Row key={conversation.id} conversation={conversation} open={conversation.id === openId} />
              ))}
            </ul>
            {q ? (
              <MessageResults q={q} nothingAbove={!shown.length} />
            ) : (
              !shown.length &&
              (conversations?.length ? (
                <Empty title={t("noChatsFilter")} />
              ) : (
                <Empty title={t("noChatsTitle")} body={t("noChatsBody")}>
                  <Link to="/friends" className="inline-flex min-h-11 items-center rounded-xl bg-brand px-4 text-sm font-medium text-brand-ink hover:bg-brand-strong">
                    {t("addFriend")}
                  </Link>
                </Empty>
              ))
            )}
          </>
        )}
      </div>
      <NewGroupDialog open={creating} onClose={() => setCreating(false)} />
    </aside>
  );
}

function Skeleton() {
  return (
    <div aria-hidden>
      {[60, 45, 70, 50, 65].map((width) => (
        <div key={width} className="animate-shimmer flex items-center gap-3 px-2 py-3">
          <div className="size-12 rounded-full bg-line" />
          <div className="flex-1 space-y-2.5">
            <div className="h-3 rounded-full bg-line" style={{ width: `${width}%` }} />
            <div className="h-2.5 w-4/5 rounded-full bg-line/60" />
          </div>
        </div>
      ))}
    </div>
  );
}

function Row({ conversation, open }: { conversation: Conversation; open: boolean }) {
  const t = useT();
  const me = useMe();
  const lang = useLang();
  const draft = useDrafts((state) => state.drafts[conversation.id]);
  const typing = useTyping((state) => state.typing[conversation.id]?.length ?? 0) > 0;
  const settings = useConversationSettings();
  const { lastMessage: last, unread, muted, pinned, archived } = conversation;
  const set = (changes: Parameters<typeof settings.mutate>[0]["settings"]) => () =>
    settings.mutate({ id: conversation.id, settings: changes });

  // Archiving takes this row off the list, and callbacks given to mutate() die with their component.
  const archive = (on: boolean) =>
    settings.mutateAsync({ id: conversation.id, settings: { archived: on } }).then(
      () => toast(t(on ? "archivedDone" : "unarchivedDone"), { action: { label: t("undo"), onClick: set({ archived: !on }) } }),
      (error) => toast.error(errorText(error)),
    );

  const author = last && conversation.type === "group" && last.type === "message" && !last.deletedAt
    ? `${last.sender.id === me.id ? t("you") : last.sender.fullName.split(" ")[0]}`
    : "";

  return (
    <li>
      <ContextMenu.Root>
        <ContextMenu.Trigger asChild>
          <Link
            to={`/c/${conversation.id}`}
            aria-current={open ? "page" : undefined}
            className={cx("flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors", open ? "bg-brand-soft" : "hover:bg-brand-soft/50")}
          >
            <ConversationAvatar conversation={conversation} />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <Cut className={cx("text-[0.95rem]", unread ? "font-semibold" : "font-medium")}>{titleOf(conversation)}</Cut>
                {last && <time dateTime={last.createdAt} className="shrink-0 text-xs text-ink-3">{listTime(last.createdAt, lang)}</time>}
              </span>
              <span className="mt-1 flex items-center gap-1.5 text-[0.83rem] text-ink-3">
                {typing ? (
                  <span className="min-w-0 flex-1 truncate font-medium text-lamp-text">{t("typing")}</span>
                ) : draft && !open ? (
                  <span className="flex min-w-0 flex-1 gap-1">
                    <span className="shrink-0 font-medium text-lamp-text">{t("draft")}</span> <Cut>{draft}</Cut>
                  </span>
                ) : (
                  <>
                    {last?.sender.id === me.id && last.type === "message" && !last.deletedAt && <Ticks message={last} conversation={conversation} />}
                    <span className={cx("flex min-w-0 flex-1 gap-1", unread > 0 && "text-ink-2")}>
                      {author && <span className="max-w-2/5 shrink-0 truncate"><bdi>{author}</bdi>:</span>}
                      {last && <Cut>{previewText(last, me.id, t)}</Cut>}
                    </span>
                  </>
                )}
                {muted && <BellOff className="size-4 shrink-0" aria-label={t("muted")} />}
                {pinned && <Pin className="size-4 shrink-0" aria-label={t("pinChat")} />}
                {unread > 0 && (
                  <span
                    aria-label={t("unreadCount", { n: unread })}
                    className={cx("grid h-5.5 min-w-5.5 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold", muted ? "bg-line text-ink-2" : "bg-lamp text-lamp-ink")}
                  >
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </span>
            </span>
          </Link>
        </ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Content className={MENU}>
            <ContextMenu.Item className={MENU_ITEM} onSelect={set({ pinned: !pinned })}>
              {pinned ? <PinOff className="size-4.5" /> : <Pin className="size-4.5" />} {t(pinned ? "unpinChat" : "pinChat")}
            </ContextMenu.Item>
            <ContextMenu.Item className={MENU_ITEM} onSelect={set({ muted: !muted })}>
              {muted ? <Bell className="size-4.5" /> : <BellOff className="size-4.5" />} {t(muted ? "unmute" : "mute")}
            </ContextMenu.Item>
            <ContextMenu.Item className={MENU_ITEM} onSelect={() => archive(!archived)}>
              {archived ? <ArchiveRestore className="size-4.5" /> : <Archive className="size-4.5" />} {t(archived ? "unarchive" : "archive")}
            </ContextMenu.Item>
          </ContextMenu.Content>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </li>
  );
}

function MessageResults({ q, nothingAbove }: { q: string; nothingAbove: boolean }) {
  const t = useT();
  const me = useMe();
  const lang = useLang();
  const { data: conversations } = useConversations();
  const { data: messages, isFetching } = useSearch(q);
  if (!messages) return null;
  if (!messages.length) return nothingAbove && !isFetching ? <Empty title={t("noResults", { q })} /> : null;
  return (
    <section aria-label={t("messagesFound")}>
      <h2 className="px-2.5 pt-4 pb-1.5 text-xs font-medium text-ink-3">{t("messagesFound")}</h2>
      <ul>
        {messages.map((message) => {
          const conversation = conversations?.find((c) => c.id === message.conversationId);
          if (!conversation) return null;
          return (
            <li key={message.id}>
              <Link to={`/c/${conversation.id}?m=${message.id}`} className="block rounded-2xl px-2.5 py-2.5 hover:bg-brand-soft/50">
                <span className="flex items-baseline justify-between gap-2">
                  <Cut className="text-sm font-medium">{titleOf(conversation)}</Cut>
                  <time dateTime={message.createdAt} className="shrink-0 text-xs text-ink-3">{listTime(message.createdAt, lang)}</time>
                </span>
                <span className="mt-0.5 line-clamp-2 text-[0.83rem] leading-relaxed text-ink-2">
                  {message.sender.id === me.id ? t("you") : message.sender.fullName}: <Highlight text={message.content} q={q} />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Shows the part of a text around the match, with the match marked. */
export function Highlight({ text, q }: { text: string; q: string }) {
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  if (at < 0) return <bdi>{text}</bdi>;
  const start = Math.max(0, at - 30);
  return (
    <bdi>
      {start > 0 && "…"}
      {text.slice(start, at)}
      <mark className="rounded bg-lamp/40 text-inherit">{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </bdi>
  );
}
