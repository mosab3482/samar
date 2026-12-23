import { Users } from "lucide-react";
import { useState } from "react";
import { useT } from "../../i18n";
import { mediaUrl } from "../../lib/api";
import type { Conversation, PublicUser } from "../../types";
import { cx } from "../../lib/cx";

const TONES = ["#2f6f73", "#8a5a44", "#5d6b2f", "#7a4a63", "#3f668f", "#6b5a8a", "#96603a", "#3d7355"];
const toneOf = (id: string) => TONES[[...id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % TONES.length];

const SIZES = { xs: "size-7 text-xs", sm: "size-9 text-sm", md: "size-12 text-lg", lg: "size-24 text-4xl" };
type Size = keyof typeof SIZES;

function Picture({ src, className }: { src: string; className: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <img
      src={mediaUrl(src)}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
      className={cx("absolute inset-0 size-full object-cover", className)}
    />
  );
}

export function Avatar({ user, size = "md", online }: { user: PublicUser; size?: Size; online?: boolean }) {
  const t = useT();
  return (
    <span className={cx("relative block shrink-0", SIZES[size])}>
      <span
        aria-hidden
        className="grid size-full place-items-center rounded-full font-medium text-white"
        style={{ background: toneOf(user.id) }}
      >
        {[...user.fullName.trim()][0]?.toUpperCase()}
      </span>
      {user.avatar && <Picture key={user.avatar} src={user.avatar} className="rounded-full" />}
      {online && (
        <span
          role="img"
          aria-label={t("online")}
          className={cx("absolute rounded-full border-[2.5px] border-surface bg-online", size === "lg" ? "end-1.5 bottom-1.5 size-5" : "-end-0.5 bottom-0 size-3.5")}
        />
      )}
    </span>
  );
}

/** People are round, groups are square, so they can be told apart at a glance. */
export function ConversationAvatar({ conversation, size = "md" }: { conversation: Conversation; size?: Size }) {
  if (conversation.peer) return <Avatar user={conversation.peer} size={size} online={conversation.peer.online} />;
  return (
    <span
      aria-hidden
      className={cx("relative grid shrink-0 place-items-center rounded-[30%] bg-brand-soft text-ink-2", SIZES[size])}
    >
      <Users className="size-1/2" />
      {conversation.avatar && <Picture key={conversation.avatar} src={conversation.avatar} className="rounded-[30%]" />}
    </span>
  );
}
