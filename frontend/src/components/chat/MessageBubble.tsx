import {
  Copy, EllipsisVertical, Forward, Pencil, Pin, PinOff, Reply, RotateCw, SmilePlus, Trash2, type LucideIcon,
} from "lucide-react";
import { ContextMenu, Popover } from "radix-ui";
import { memo, useRef, useState, type MouseEvent } from "react";
import { useLang, useT } from "../../i18n";
import { QUICK_REACTIONS } from "../../lib/emoji";
import { directionOf, isOnlyEmoji, linkify, quoteText } from "../../lib/text";
import { clock } from "../../lib/time";
import type { Conversation, Message, Quote } from "../../types";
import { Avatar } from "../ui/Avatar";
import { cx } from "../../lib/cx";
import { MENU, MENU_ITEM } from "../ui/overlays";
import { Attachments } from "./Attachments";
import { ContactCard } from "./ContactCard";
import { useChat } from "./context";
import { EmojiPicker } from "./EmojiPicker";
import { Ticks } from "./Ticks";

interface Props {
  message: Message;
  conversation: Conversation;
  /** Compared to decide whether to draw again, because `conversation` changes with every event. */
  readers: number;
  pinned: boolean;
  first: boolean;
  last: boolean;
  /** Came in while the chat was open, so it makes an entrance. */
  fresh?: boolean;
}

export const MessageBubble = memo(
  function MessageBubble({ message, conversation, pinned, first, last, fresh }: Props) {
    const t = useT();
    const lang = useLang();
    const chat = useChat();
    const bubble = useRef<HTMLDivElement>(null);
    const mine = message.sender.id === chat.myId;
    const deleted = Boolean(message.deletedAt);
    const big = !deleted && !message.attachments.length && !message.replyTo && !message.status && !message.contact && isOnlyEmoji(message.content);
    const actionable = !deleted && !message.delivery;
    const headed = Boolean((chat.isGroup && !mine && first) || (message.forwarded && !deleted));
    const photosOnly = (message.attachments.some((a) => a.kind === "image") || Boolean(message.contact)) && !message.content;

    // The button opens the same menu as a right click or a long press.
    const openMenu = (event: MouseEvent<HTMLElement>) => {
      const { left, bottom } = event.currentTarget.getBoundingClientRect();
      bubble.current?.dispatchEvent(new window.MouseEvent("contextmenu", { bubbles: true, clientX: left, clientY: bottom + 4 }));
    };

    const meta = (
      <span className={cx("ms-auto flex items-center gap-1 self-end text-[0.7rem] leading-none", big ? "text-ink-3 pictured:rounded-full pictured:bg-surface pictured:px-2 pictured:py-1" : mine ? "text-mine-dim" : "text-ink-3")}>
        {pinned && <Pin className="size-3" aria-label={t("pinnedMessage")} />}
        {message.editedAt && !deleted && <span>{t("edited")}</span>}
        <time dateTime={message.createdAt}>{clock(message.createdAt, lang)}</time>
        {mine && !deleted && <Ticks message={message} conversation={conversation} onMine={!big} />}
      </span>
    );

    return (
      <div id={`m-${message.id}`} className={cx("group/message flex items-end gap-2", first ? "mt-3" : "mt-0.75", mine && "flex-row-reverse", fresh && "animate-arrive")}>
        {chat.isGroup && !mine && <span className="w-7 shrink-0">{last && <Avatar user={message.sender} size="xs" />}</span>}

        <div className={cx("flex max-w-[82%] min-w-0 flex-col @2xl:max-w-[68%]", mine ? "items-end" : "items-start")}>
          <ContextMenu.Root>
            <ContextMenu.Trigger asChild disabled={Boolean(message.delivery)}>
              <div
                ref={bubble}
                className={cx(
                  "max-w-full min-w-0 [overflow-wrap:anywhere]",
                  !big && "rounded-2xl",
                  !big && "pictured:ring-1 pictured:ring-canvas/30",
                  !big && (mine ? "bg-mine text-mine-ink" : "bg-theirs text-ink"),
                  !big && last && (mine ? "rounded-ee-md" : "rounded-es-md"),
                  message.delivery === "failed" && "opacity-75",
                )}
              >
                {chat.isGroup && !mine && first && !big && (
                  <p className="px-3.5 pt-2.5 text-[0.8rem] font-medium text-lamp-text"><bdi>{message.sender.fullName}</bdi></p>
                )}
                {message.forwarded && !deleted && (
                  <p className={cx("flex items-center gap-1.5 px-3.5 pt-2.5 text-xs", mine ? "text-mine-dim" : "text-ink-3")}>
                    <Forward className="size-3.5 rtl:-scale-x-100" aria-hidden /> {t("forwarded")}
                  </p>
                )}
                {message.replyTo && <QuoteBlock quote={message.replyTo} mine={mine} />}
                {message.status && <StatusQuote message={message} mine={mine} />}
                {message.contact && <ContactCard user={message.contact} mine={mine} />}
                {message.attachments.length > 0 && <Attachments message={message} mine={mine} />}
                <div className={cx("flex flex-wrap items-end gap-x-3 gap-y-1.5", big ? "flex-col" : photosOnly ? "px-3 pt-1.5 pb-2" : cx("px-3.5 pb-2.5", headed && !message.replyTo && !message.status && !message.attachments.length ? "pt-0.5" : "pt-2.5"))}>
                  {deleted ? (
                    <p className={cx("text-sm italic", mine ? "text-mine-dim" : "text-ink-3")}>{t("deletedMessage")}</p>
                  ) : (
                    message.content && (
                      <p dir={directionOf(message.content)} className={cx("min-w-0 whitespace-pre-wrap", big ? "text-5xl leading-tight" : "text-[0.95rem] leading-relaxed")}>
                        <Text content={message.content} />
                      </p>
                    )
                  )}
                  {meta}
                </div>
              </div>
            </ContextMenu.Trigger>
            <Menu message={message} mine={mine} pinned={pinned} />
          </ContextMenu.Root>

          {message.reactions.length > 0 && (
            <div className="z-1 -mt-1.5 flex flex-wrap gap-1 px-2">
              {message.reactions.map(({ emoji, userIds }) => {
                const own = userIds.includes(chat.myId);
                const names = userIds.map((id) => (id === chat.myId ? t("you") : conversation.members.find((m) => m.user.id === id)?.user.fullName)).filter(Boolean);
                return (
                  <button
                    key={emoji}
                    type="button"
                    aria-pressed={own}
                    title={names.join(t("listComma"))}
                    disabled={!chat.canSend}
                    onClick={() => chat.react(message, emoji)}
                    className={cx("flex h-6.5 items-center gap-1 rounded-full border-2 bg-raised px-1.5 text-xs", own ? "border-lamp font-medium text-ink" : "border-canvas text-ink-2")}
                  >
                    <span className="text-sm leading-none">{emoji}</span>
                    {userIds.length > 1 && userIds.length}
                  </button>
                );
              })}
            </div>
          )}

          {message.delivery === "failed" && (
            <p className="mt-1.5 flex items-center gap-3 rounded-lg text-xs text-danger pictured:bg-surface pictured:px-2.5">
              {t("notSent")}
              <button type="button" onClick={() => chat.retry(message)} className="flex min-h-8 items-center gap-1 font-medium underline underline-offset-4">
                <RotateCw className="size-3.5" aria-hidden /> {t("retry")}
              </button>
              <button type="button" onClick={() => chat.discard(message)} className="min-h-8 underline underline-offset-4">{t("delete")}</button>
            </p>
          )}
        </div>

        {actionable && (
          <div className="flex self-center rounded-xl opacity-0 pictured:bg-surface transition-opacity group-focus-within/message:opacity-100 group-hover/message:opacity-100 @max-md:hidden has-data-[state=open]:opacity-100">
            {chat.canSend && (
              <>
                <ReactButton message={message} />
                <HoverButton icon={Reply} label={t("reply")} directional onClick={() => chat.reply(message)} />
              </>
            )}
            <HoverButton icon={EllipsisVertical} label={t("messageActions")} onClick={openMenu} />
          </div>
        )}
      </div>
    );
  },
  (a, b) =>
    a.message === b.message && a.readers === b.readers && a.pinned === b.pinned && a.first === b.first && a.last === b.last &&
    a.conversation.members.length === b.conversation.members.length,
);

function Text({ content }: { content: string }) {
  return linkify(content).map(({ text, href }, i) =>
    href ? (
      <a key={i} href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-3" dir="ltr">{text}</a>
    ) : (
      text
    ),
  );
}

function QuoteBlock({ quote, mine }: { quote: Quote; mine: boolean }) {
  const t = useT();
  const { jumpTo, myId } = useChat();
  return (
    <button
      type="button"
      disabled={quote.deleted}
      onClick={() => jumpTo(quote.id)}
      className={cx("m-1.5 mb-0 block w-[calc(100%-0.75rem)] rounded-xl px-3 py-2 text-start text-[0.83rem] leading-relaxed", mine ? "bg-mine-well" : "bg-theirs-well")}
    >
      <span className={cx("block font-medium", mine ? "" : "text-lamp-text")}><bdi>{quote.sender.id === myId ? t("you") : quote.sender.fullName}</bdi></span>
      <span className={cx("line-clamp-2", quote.deleted && "italic", !mine && "text-ink-2")}><bdi>{quoteText(quote, t)}</bdi></span>
    </button>
  );
}

/** What a message answers, when it answers a status. The status itself may be gone. */
function StatusQuote({ message: { status, sender }, mine }: { message: Message; mine: boolean }) {
  const t = useT();
  const { myId } = useChat();
  return (
    <div className={cx("m-1.5 mb-0 rounded-xl px-3 py-2 text-[0.83rem] leading-relaxed", mine ? "bg-mine-well" : "bg-theirs-well")}>
      <span className={cx("block font-medium", mine ? "" : "text-lamp-text")}>{t(sender.id === myId ? "statusAnswered" : "yourStatus")}</span>
      <span className={cx("line-clamp-2", !mine && "text-ink-2")}><bdi>{status?.text || t("photo")}</bdi></span>
    </div>
  );
}

interface HoverButtonProps {
  icon: LucideIcon;
  label: string;
  directional?: boolean;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
}

function HoverButton({ icon: Icon, label, directional, ...props }: HoverButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} className="grid size-8.5 place-items-center rounded-lg text-ink-3 hover:bg-surface hover:text-ink" {...props}>
      <Icon className={cx("size-4.5", directional && "rtl:-scale-x-100")} aria-hidden />
    </button>
  );
}

function ReactButton({ message }: { message: Message }) {
  const t = useT();
  const { react } = useChat();
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button type="button" aria-label={t("react")} title={t("react")} className="grid size-8.5 place-items-center rounded-lg text-ink-3 hover:bg-surface hover:text-ink data-[state=open]:bg-surface">
          <SmilePlus className="size-4.5" aria-hidden />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content sideOffset={6} collisionPadding={12} className={cx(MENU, "p-0")}>
          <EmojiPicker
            onPick={(emoji) => {
              react(message, emoji);
              setOpen(false);
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Menu({ message, mine, pinned }: { message: Message; mine: boolean; pinned: boolean }) {
  const t = useT();
  const chat = useChat();
  const active = !message.deletedAt;
  const own = message.reactions.find((r) => r.userIds.includes(chat.myId))?.emoji;
  const item = (icon: LucideIcon, label: string, onSelect: () => void, danger = false) => {
    const Icon = icon;
    return (
      <ContextMenu.Item className={cx(MENU_ITEM, danger && "text-danger")} onSelect={onSelect}>
        <Icon className="size-4.5" aria-hidden /> {label}
      </ContextMenu.Item>
    );
  };
  return (
    <ContextMenu.Portal>
      {/* Reply and edit move the focus to the text box, so the menu must not take it back. */}
      <ContextMenu.Content className={MENU} collisionPadding={12} onCloseAutoFocus={(event) => event.preventDefault()}>
        {active && chat.canSend && (
          <>
            <ContextMenu.Group aria-label={t("react")} className="mb-1 flex justify-between gap-0.5 border-b border-line pb-1.5">
              {QUICK_REACTIONS.map((emoji) => (
                <ContextMenu.Item
                  key={emoji}
                  onSelect={() => chat.react(message, emoji)}
                  className={cx("grid size-10 place-items-center rounded-xl text-xl outline-none data-[highlighted]:bg-brand-soft", own === emoji && "bg-lamp/35")}
                >
                  {emoji}
                </ContextMenu.Item>
              ))}
            </ContextMenu.Group>
            {item(Reply, t("reply"), () => chat.reply(message))}
          </>
        )}
        {active && message.content && item(Copy, t("copyText"), () => chat.copy(message))}
        {active && chat.forward && item(Forward, t("forward"), () => chat.forward?.(message))}
        {active && mine && chat.canSend && item(Pencil, t("edit"), () => chat.edit(message))}
        {active && (!chat.isGroup || chat.isAdmin) && item(pinned ? PinOff : Pin, t(pinned ? "unpin" : "pin"), () => chat.pin(message, !pinned))}
        {item(Trash2, t("delete"), () => chat.remove(message), true)}
      </ContextMenu.Content>
    </ContextMenu.Portal>
  );
}
