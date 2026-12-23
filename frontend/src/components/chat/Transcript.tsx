import { Fragment, useState } from "react";
import { useLang, useT } from "../../i18n";
import { cx } from "../../lib/cx";
import { readersOf } from "../../lib/messageCache";
import { systemText } from "../../lib/text";
import { dayLabel } from "../../lib/time";
import type { Conversation, Message } from "../../types";
import { Avatar } from "../ui/Avatar";
import { CallLine } from "./CallLine";
import { useChat } from "./context";
import { MessageBubble } from "./MessageBubble";

const GROUP_GAP = 5 * 60_000;

/** Messages by one person, close in time, are drawn as one block. */
const continues = (a: Message | undefined, b: Message | undefined) =>
  Boolean(
    a && b && a.type === "message" && b.type === "message" && a.sender.id === b.sender.id &&
      Date.parse(b.createdAt) - Date.parse(a.createdAt) < GROUP_GAP &&
      new Date(a.createdAt).toDateString() === new Date(b.createdAt).toDateString(),
  );

interface Props {
  messages: Message[];
  conversation: Conversation;
  /** Ids of the people who are writing now. */
  typing: string[];
  pinned: Set<string>;
  /** The message that the "new messages" line goes above. */
  firstNew?: string;
  /** Whether a screen reader should announce what comes in. */
  live?: boolean;
}

/** Messages in order, with days, system lines and whoever is writing. Needs a ChatContext. */
export function Transcript({ messages, conversation, typing, pinned, firstNew, live }: Props) {
  const t = useT();
  const lang = useLang();
  const { myId, isGroup } = useChat();
  const [since] = useState(() => new Date().toISOString());
  return (
    <>
      <div role={live ? "log" : undefined} aria-label={live ? t("messages") : undefined}>
        {messages.map((message, i) => {
          const before = messages[i - 1];
          const after = messages[i + 1];
          const newDay = !before || new Date(before.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
          const isFirstNew = message.id === firstNew;
          const first = newDay || isFirstNew || !continues(before, message);
          return (
            <Fragment key={message.clientId ?? message.id}>
              {newDay && (
                <p className="my-4 text-center text-xs text-ink-3">
                  <span className="rounded-full bg-surface px-3 py-1.5">{dayLabel(message.createdAt, lang)}</span>
                </p>
              )}
              {isFirstNew && (
                <p className="my-4 flex items-center gap-3 text-xs font-medium text-lamp-text before:h-px before:flex-1 before:bg-lamp/50 after:h-px after:flex-1 after:bg-lamp/50">
                  <span className="pictured:rounded-full pictured:bg-surface pictured:px-3 pictured:py-1.5">{t("newMessages")}</span>
                </p>
              )}
              {message.type === "system" ? (
                <p className="mx-auto my-3 w-fit max-w-md rounded-2xl text-center text-xs leading-relaxed text-ink-3 pictured:bg-surface pictured:px-3 pictured:py-1.5">{systemText(message, myId, t)}</p>
              ) : message.type === "call" ? (
                <CallLine message={message} />
              ) : (
                <MessageBubble
                  message={message}
                  conversation={conversation}
                  readers={message.sender.id === myId ? readersOf(message, conversation) : 0}
                  pinned={pinned.has(message.id)}
                  first={first}
                  last={!continues(message, after) || after?.id === firstNew}
                  fresh={message.createdAt > since}
                />
              )}
            </Fragment>
          );
        })}
      </div>
      {typing.length > 0 && (
        <div className="animate-pop mt-3 flex items-end gap-2">
          {isGroup && typing.slice(0, 3).map((id) => {
            const member = conversation.members.find((m) => m.user.id === id);
            return member && <Avatar key={id} user={member.user} size="xs" />;
          })}
          <div aria-hidden className="flex gap-1 rounded-2xl rounded-es-md bg-theirs px-4 py-3.5">
            {[0, 1, 2].map((dot) => (
              <span key={dot} className="size-2 rounded-full bg-ink-3" style={{ animation: "typing 1.2s infinite", animationDelay: `${dot * 160}ms` }} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/** The shape of a chat while it loads, so the page does not jump when it arrives. */
export function TranscriptSkeleton() {
  return (
    <div aria-hidden className="animate-shimmer mx-auto flex w-full max-w-4xl flex-1 flex-col justify-end gap-2.5 px-3 pb-4 md:px-6">
      {[["w-52", 0], ["w-72", 0], ["w-40", 1], ["w-60", 0], ["w-64", 1], ["w-44", 1]].map(([width, mine], i) => (
        <div key={i} className={cx("h-11 max-w-[82%] rounded-2xl", width as string, mine ? "self-end bg-line" : "bg-theirs")} />
      ))}
    </div>
  );
}
