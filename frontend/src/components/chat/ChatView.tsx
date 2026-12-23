import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { t as say, useT } from "../../i18n";
import { copyText, prepareFile } from "../../lib/media";
import { titleOf } from "../../lib/text";
import { useMe } from "../../queries/auth";
import { usePins } from "../../queries/conversations";
import {
  useDeleteMessage, usePinMessage, useReachMessage, useReact, useSend, type OutgoingFile,
} from "../../queries/messages";
import { signalRead } from "../../realtime/socket";
import { useConnection } from "../../stores/session";
import { startCall } from "../../realtime/call";
import type { Attachment, Conversation, Message } from "../../types";
import { Confirm } from "../ui/overlays";
import { Wallpaper } from "../wallpaper/Wallpaper";
import { useWallpaper } from "../wallpaper/store";
import { ChatContext, type ChatActions } from "./context";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { DetailsPanel } from "./DetailsPanel";
import { ForwardDialog } from "./SendToDialog";
import { ContactPicker } from "./ContactCard";
import { Lightbox } from "./Lightbox";
import { MessageList } from "./MessageList";
import { PinnedBar } from "./PinnedBar";
import { SearchPanel } from "./SearchPanel";

const MAX_FILES = 6;
const MAX_BYTES = 10 * 1024 * 1024;

export type Panel = "details" | "search" | null;

export function ChatView({ conversation }: { conversation: Conversation }) {
  const t = useT();
  const me = useMe();
  const { id } = conversation;
  const isGroup = conversation.type === "group";
  const isAdmin = conversation.members.find((m) => m.user.id === me.id)?.role === "admin";

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [files, setFiles] = useState<OutgoingFile[]>([]);
  const [removing, setRemoving] = useState<Message | null>(null);
  const [choosingContact, setChoosingContact] = useState(false);
  const [forwarding, setForwarding] = useState<Message | null>(null);
  const [photo, setPhoto] = useState<Attachment | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [target, setTarget] = useState<{ id: string } | null>(null);
  const [dropping, setDropping] = useState(false);

  const wallpaper = useWallpaper(id);

  const { send, retry, discard } = useSend(id, me);
  const reach = useReachMessage(id);
  const { mutate: react } = useReact();
  const { mutate: deleteMessage } = useDeleteMessage();
  const { mutate: setPin } = usePinMessage();
  const { data: pins = [] } = usePins(id);

  useReadSignals(conversation, me.id);

  const jumpTo = useCallback(
    (messageId: string) =>
      reach(messageId).then((found) => {
        if (found) setTarget({ id: messageId });
        else toast.error(say("cannotReach"));
      }),
    [reach],
  );

  // A search result opens the chat at one message: /c/<id>?m=<message>
  const [params, setParams] = useSearchParams();
  const wanted = params.get("m");
  useEffect(() => {
    if (!wanted) return;
    setParams({}, { replace: true });
    void jumpTo(wanted);
  }, [wanted, jumpTo, setParams]);

  // The list changes often, for example with every "last seen". A call only needs the newest version.
  const latest = useRef(conversation);
  useEffect(() => {
    latest.current = conversation;
  }, [conversation]);

  const actions = useMemo<ChatActions>(
    () => ({
      myId: me.id,
      isGroup,
      isAdmin,
      canSend: conversation.canSend,
      jumpTo,
      reply: (message) => {
        setEditing(null);
        setReplyTo(message);
      },
      edit: (message) => {
        setReplyTo(null);
        setEditing(message);
      },
      react: (message, emoji) => {
        const mine = message.reactions.find((r) => r.userIds.includes(me.id))?.emoji;
        react({ id: message.id, emoji: mine === emoji ? null : emoji });
      },
      call: !isGroup && conversation.canSend ? (kind) => void startCall(latest.current, kind) : undefined,
      forward: setForwarding,
      remove: setRemoving,
      pin: (message, on) => setPin({ message, on }),
      copy: async (message) => {
        if (await copyText(message.content)) toast.success(say("copied"));
      },
      retry,
      discard,
      openPhoto: setPhoto,
    }),
    [me.id, isGroup, isAdmin, conversation.canSend, jumpTo, react, setPin, retry, discard],
  );

  const addFiles = async (chosen: File[]) => {
    if (!chosen.length) return;
    if (files.length + chosen.length > MAX_FILES) toast.error(t("tooManyFiles"));
    const prepared = await Promise.all(chosen.slice(0, MAX_FILES - files.length).map(prepareFile));
    const fitting = prepared.filter(({ file }) => file.size <= MAX_BYTES);
    if (fitting.length < prepared.length) toast.error(t("error.FILE_TOO_LARGE"));
    setFiles((now) => [...now, ...fitting].slice(0, MAX_FILES));
  };

  const acceptsDrop = (event: DragEvent) =>
    conversation.canSend && !editing && event.dataTransfer.types.includes("Files");

  const canDeleteForAll = removing && (removing.sender.id === me.id || (isGroup && isAdmin)) && !removing.deletedAt;

  return (
    <ChatContext value={actions}>
      <section
        aria-label={titleOf(conversation)}
        className="relative flex min-w-0 flex-1 flex-col bg-canvas"
        onDragOver={(event) => {
          if (!acceptsDrop(event)) return;
          event.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node) && setDropping(false)}
        onDrop={(event) => {
          setDropping(false);
          if (!acceptsDrop(event)) return;
          event.preventDefault();
          void addFiles([...event.dataTransfer.files]);
        }}
      >
        <ChatHeader conversation={conversation} panel={panel} onPanel={(next) => setPanel(panel === next ? null : next)} />
        {pins.length > 0 && <PinnedBar pins={pins} canUnpin={!isGroup || Boolean(isAdmin)} />}
        <div data-pictured={wallpaper === "plain" ? undefined : ""} className="relative isolate flex min-h-0 flex-1 flex-col">
          <Wallpaper id={wallpaper} />
          <MessageList
            conversation={conversation}
            pinnedIds={pins}
            target={target}
            onReached={() => setTarget(null)}
          />
        </div>
        <Composer
          conversation={conversation}
          replyTo={replyTo}
          editing={editing}
          files={files}
          onFiles={addFiles}
          onRemoveFile={(index) => setFiles((now) => now.filter((_, i) => i !== index))}
          onContact={() => setChoosingContact(true)}
          onCancel={() => {
            setReplyTo(null);
            setEditing(null);
          }}
          onSend={(content, voice) => {
            const quote = replyTo && {
              id: replyTo.id, sender: replyTo.sender, content: replyTo.content,
              kind: replyTo.attachments[0]?.kind ?? (replyTo.contact ? ("contact" as const) : null), deleted: false,
            };
            send({ content, replyTo: quote, files: voice ? [voice] : files });
            setReplyTo(null);
            if (!voice) setFiles([]);
          }}
        />
        {dropping && (
          <div className="animate-fade pointer-events-none absolute inset-3 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-lamp bg-surface/90 text-lg font-medium">
            {t("dropFiles")}
          </div>
        )}
      </section>

      {panel === "details" && <DetailsPanel conversation={conversation} onClose={() => setPanel(null)} />}
      {panel === "search" && <SearchPanel conversation={conversation} onClose={() => setPanel(null)} />}

      <Lightbox photo={photo} onClose={() => setPhoto(null)} />
      <ContactPicker open={choosingContact} conversation={conversation} onClose={() => setChoosingContact(false)} onSend={(people) => people.forEach((contact) => send({ content: "", contact }))} />
      <ForwardDialog message={forwarding} onClose={() => setForwarding(null)} />
      <Confirm
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={t("deleteTitle")}
        body={canDeleteForAll ? t("deleteForAllHint") : t("deleteForMe")}
        actions={[
          ...(canDeleteForAll
            ? [{ label: t("deleteForAll"), onSelect: () => deleteMessage({ id: removing.id, scope: "everyone" as const }) }]
            : []),
          { label: t("deleteForMe"), danger: !canDeleteForAll, onSelect: () => removing && deleteMessage({ id: removing.id, scope: "me" }) },
        ]}
      />
    </ChatContext>
  );
}

/** Tells the server what has been read, but only while the reader can actually see it. */
function useReadSignals({ id, unread, lastMessage }: Conversation, myId: string) {
  const epoch = useConnection((state) => state.epoch);
  const marked = useRef<string | null>(null);
  const lastId = lastMessage?.id;
  const fromOther = lastMessage?.sender.id !== myId;

  useEffect(() => {
    const mark = () => {
      if (document.hidden || !lastId) return;
      if (unread === 0 && (!fromOther || marked.current === lastId)) return;
      if (signalRead(id)) marked.current = lastId;
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [id, unread, lastId, fromOther, epoch]);
}
