import { ArrowLeft, PanelRight, Phone, Search, Video } from "lucide-react";
import { useNavigate } from "react-router";
import { useLang, useT } from "../../i18n";
import { titleOf } from "../../lib/text";
import { lastSeenText } from "../../lib/time";
import { useMe } from "../../queries/auth";
import { useTyping } from "../../stores/session";
import type { Conversation } from "../../types";
import { ConversationAvatar } from "../ui/Avatar";
import { IconButton } from "../ui/controls";
import type { Panel } from "./ChatView";
import { useChat } from "./context";
import { Cut } from "../ui/Cut";

const NOBODY: string[] = [];

/** "typing…", "online", "last seen" or the number of members, whichever says the most right now. */
function useStatus(conversation: Conversation): { text: string; lively: boolean } {
  const t = useT();
  const me = useMe();
  const lang = useLang();
  const typing = (useTyping((state) => state.typing[conversation.id]) ?? NOBODY).filter((id) => id !== me.id);
  const { peer, members } = conversation;
  if (typing.length > 1) return { text: t("typingMany"), lively: true };
  if (typing.length === 1) {
    const name = members.find((m) => m.user.id === typing[0])?.user.fullName ?? "";
    return { text: peer ? t("typing") : t("typingOne", { name }), lively: true };
  }
  if (!peer) return { text: t("members", { n: members.length }), lively: false };
  if (peer.online) return { text: t("online"), lively: true };
  return { text: peer.lastSeenAt ? lastSeenText(peer.lastSeenAt, lang) : `@${peer.username}`, lively: false };
}

interface Props {
  conversation: Conversation;
  panel: Panel;
  onPanel: (panel: "details" | "search") => void;
}

export function ChatHeader({ conversation, panel, onPanel }: Props) {
  const t = useT();
  const navigate = useNavigate();
  const status = useStatus(conversation);
  const { call } = useChat();
  return (
    <header className="flex items-center gap-1 border-b border-line bg-surface px-2 py-2 md:px-4">
      <IconButton icon={ArrowLeft} label={t("back")} directional className="md:hidden" onClick={() => navigate("/")} />
      <button type="button" onClick={() => onPanel("details")} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1 text-start">
        <ConversationAvatar conversation={conversation} size="sm" />
        <span className="min-w-0">
          <Cut className="leading-snug font-semibold">{titleOf(conversation)}</Cut>
          <span aria-live="polite" className={`block truncate text-xs ${status.lively ? "font-medium text-lamp-text" : "text-ink-3"}`}>
            <bdi>{status.text}</bdi>
          </span>
        </span>
      </button>
      {call && (
        <>
          <IconButton icon={Phone} label={t("voiceCall")} onClick={() => call("voice")} />
          <IconButton icon={Video} label={t("videoCall")} onClick={() => call("video")} />
        </>
      )}
      <IconButton icon={Search} label={t("searchInChat")} active={panel === "search"} onClick={() => onPanel("search")} />
      <IconButton icon={PanelRight} label={t("details")} directional active={panel === "details"} className={call && "max-md:hidden"} onClick={() => onPanel("details")} />
    </header>
  );
}
