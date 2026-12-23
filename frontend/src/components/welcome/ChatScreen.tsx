import { ArrowUp, X } from "lucide-react";
import { Direction } from "radix-ui";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { LocaleContext, useT } from "../../i18n";
import { cx } from "../../lib/cx";
import { copyText } from "../../lib/media";
import { directionOf, titleOf } from "../../lib/text";
import type { Lang } from "../../stores/prefs";
import type { Attachment, PublicUser } from "../../types";
import { ChatContext, type ChatActions } from "../chat/context";
import { Lightbox } from "../chat/Lightbox";
import { PinnedBar } from "../chat/PinnedBar";
import { Transcript } from "../chat/Transcript";
import { ConversationAvatar } from "../ui/Avatar";
import { viewOf, type LocalChat, type LocalMessage } from "./localChat";
import { Cut } from "../ui/Cut";

interface Props {
  chat: LocalChat;
  viewer: PublicUser;
  lang: Lang;
  theme: "light" | "dark";
  /** Names the screen for people who cannot see it. */
  label: string;
  className?: string;
  canWrite?: boolean;
  /** The visitor has started to write. */
  onTouch?: () => void;
}

/** One person's screen, made of the app's own parts, in its own language and theme. */
export function ChatScreen({ lang, theme, label, className, ...props }: Props) {
  const dir = lang === "ar" ? "rtl" : "ltr";
  return (
    <LocaleContext value={lang}>
      <Direction.Provider dir={dir}>
        <section aria-label={label} lang={lang} dir={dir} data-theme={theme} className={cx("flex min-w-0 flex-col overflow-hidden bg-canvas text-ink", className)}>
          <Screen {...props} />
        </section>
      </Direction.Provider>
    </LocaleContext>
  );
}

function Screen({ chat, viewer, canWrite = true, onTouch }: Omit<Props, "lang" | "theme" | "label" | "className">) {
  const t = useT();
  const { messages, conversation, source, pins, writing } = viewOf(chat, viewer.id);
  const [replyTo, setReplyTo] = useState<LocalMessage | null>(null);
  const [editing, setEditing] = useState<LocalMessage | null>(null);
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<Attachment | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const quiet = useRef(0);
  const isGroup = conversation.type === "group";
  const latest = useRef({ chat, source });
  useEffect(() => {
    latest.current = { chat, source };
  });

  const actions = useMemo((): ChatActions => {
    // Once the menu has closed and given the focus back.
    const focus = () => setTimeout(() => input.current?.focus());
    const original = (m: Parameters<ChatActions["reply"]>[0]) => latest.current.source(m);
    return {
      myId: viewer.id, isGroup, isAdmin: true, canSend: canWrite,
      jumpTo: (id) => {
        const element = document.getElementById(`m-${id}`);
        element?.scrollIntoView({ block: "nearest" });
        element?.classList.remove("animate-flash");
        void element?.offsetWidth;
        element?.classList.add("animate-flash");
      },
      reply: (m) => { setEditing(null); setReplyTo(original(m)); focus(); },
      edit: (m) => { setReplyTo(null); setEditing(original(m)); setDraft(m.content); focus(); },
      react: (m, emoji) => latest.current.chat.react(original(m).id, viewer.id, emoji),
      remove: (m) => (m.sender.id === viewer.id && !m.deletedAt ? latest.current.chat.removeForAll(original(m).id) : latest.current.chat.hide(original(m).id, viewer.id)),
      pin: (m, on) => latest.current.chat.pin(original(m).id, on),
      copy: (m) => void copyText(m.content),
      retry: () => {},
      discard: () => {},
      openPhoto: setPhoto,
    };
  }, [viewer.id, isGroup, canWrite]);

  const write = (value: string) => {
    setDraft(value);
    onTouch?.();
    if (editing) return;
    chat.write(viewer.id, value.trim() !== "");
    clearTimeout(quiet.current);
    quiet.current = window.setTimeout(() => chat.write(viewer.id, false), 3000);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content) return;
    if (editing) chat.edit(editing.id, content);
    else chat.send(viewer, content, replyTo);
    setDraft("");
    setReplyTo(null);
    setEditing(null);
    if (!editing) scroller.current?.scrollTo({ top: 0 });
  };

  const pinned = messages.filter((m) => pins.includes(m.id));
  const names = writing.map((id) => chat.people.find((p) => p.id === id)!.fullName);
  const status = names.length ? (isGroup ? t("typingOne", { name: names[0] }) : t("typing")) : isGroup ? t("members", { n: chat.people.length }) : t("online");
  const about = editing ? t("editing") : replyTo && t("replyingTo", { name: replyTo.sender.id === viewer.id ? t("you") : replyTo.sender.fullName });

  return (
    <ChatContext value={actions}>
      <header className="flex shrink-0 items-center gap-2.5 border-b border-line bg-surface px-3.5 py-2.5">
        <ConversationAvatar conversation={conversation} size="sm" />
        <div className="min-w-0 leading-snug">
          <Cut className="text-[0.92rem] font-medium">{titleOf(conversation)}</Cut>
          <p className={cx("truncate text-xs", names.length ? "text-lamp-text" : "text-ink-3")}>{status}</p>
        </div>
      </header>
      {pinned.length > 0 && <PinnedBar pins={pinned} canUnpin />}
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col-reverse overflow-x-hidden overflow-y-auto overscroll-contain">
        <div className="@container px-3 pt-2 pb-3">
          <Transcript messages={messages} conversation={conversation} typing={writing} pinned={new Set(pins)} />
        </div>
      </div>
      {canWrite && (
        <form onSubmit={submit} className="shrink-0 border-t border-line bg-surface p-2">
          {about && (
            <p className="flex items-center justify-between gap-2 ps-2 text-xs text-lamp-text">
              <span className="truncate">{about}</span>
              <button type="button" aria-label={t("cancel")} onClick={() => { setReplyTo(null); setEditing(null); setDraft(""); }} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:text-ink">
                <X className="size-4" aria-hidden />
              </button>
            </p>
          )}
          <div className="flex items-center gap-1.5">
            <input
              ref={input}
              dir={directionOf(draft)}
              value={draft}
              onChange={(event) => write(event.target.value)}
              maxLength={200}
              enterKeyHint="send"
              autoComplete="off"
              placeholder={t("messagePlaceholder")}
              aria-label={`${t("messagePlaceholder")} (${viewer.fullName})`}
              className="h-11 min-w-0 flex-1 rounded-xl bg-canvas px-3.5 text-base outline-none placeholder:text-ink-3 focus:ring-2 focus:ring-lamp/60 md:text-[0.95rem]"
            />
            <button type="submit" aria-label={t("send")} disabled={!draft.trim()} className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-brand-ink transition-opacity disabled:opacity-40">
              <ArrowUp className="size-5" aria-hidden />
            </button>
          </div>
        </form>
      )}
      <Lightbox photo={photo} onClose={() => setPhoto(null)} />
    </ChatContext>
  );
}
