import { ArrowUp, Check, Contact, FileText, Mic, Paperclip, Smile, Trash2, X } from "lucide-react";
import { DropdownMenu, Popover } from "radix-ui";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { useT } from "../../i18n";
import { allMessages, type Pages } from "../../lib/messageCache";
import { directionOf, previewText } from "../../lib/text";
import { duration } from "../../lib/time";
import { useEditMessage, messagesKey, type OutgoingFile } from "../../queries/messages";
import { signalTyping } from "../../realtime/socket";
import { usePrefs } from "../../stores/prefs";
import { useDrafts } from "../../stores/session";
import type { Conversation, Message } from "../../types";
import { cx } from "../../lib/cx";
import { IconButton } from "../ui/controls";
import { MENU, MENU_ITEM } from "../ui/overlays";
import { useChat } from "./context";
import { EmojiPicker } from "./EmojiPicker";
import { canRecord, useRecorder } from "./useRecorder";
import { useQueryClient } from "@tanstack/react-query";
import { Cut } from "../ui/Cut";

const TYPING_REPEAT = 2500;
const MAX_LENGTH = 4000;
const BLOCKER_TEXT = { NOT_FRIENDS: "notFriends", BLOCKED_BY_ME: "blockedByMe", UNAVAILABLE: "unavailable" } as const;

interface Props {
  conversation: Conversation;
  replyTo: Message | null;
  editing: Message | null;
  files: OutgoingFile[];
  onFiles: (files: File[]) => void;
  onRemoveFile: (index: number) => void;
  onContact: () => void;
  onCancel: () => void;
  onSend: (content: string, voice?: OutgoingFile) => void;
}

export function Composer(props: Props) {
  const t = useT();
  const { sendBlocker } = props.conversation;
  if (sendBlocker) {
    return <p className="pb-safe border-t border-line bg-surface px-6 pt-4 text-center text-sm text-ink-2">{t(BLOCKER_TEXT[sendBlocker])}</p>;
  }
  // A new key gives editing its own text box, so the draft underneath is untouched.
  return <Editor key={props.editing?.id ?? "new"} {...props} />;
}

function Editor({ conversation, replyTo, editing, files, onFiles, onRemoveFile, onContact, onCancel, onSend }: Props) {
  const t = useT();
  const { edit, myId } = useChat();
  const client = useQueryClient();
  const enterSends = usePrefs((state) => state.enterSends);
  const { id } = conversation;
  const [text, setText] = useState(() => editing?.content ?? useDrafts.getState().drafts[id] ?? "");
  const [picking, setPicking] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const lastSignal = useRef(0);
  const recorder = useRecorder();
  const { mutate: saveEdit } = useEditMessage();
  const ready = Boolean(text.trim()) || (files.length > 0 && !editing);

  const finePointer = () => window.matchMedia("(pointer: fine)").matches;

  useEffect(() => {
    if (!finePointer() && !replyTo && !editing) return;
    // An open menu holds the focus, so this waits until it has closed.
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.setSelectionRange(MAX_LENGTH, MAX_LENGTH);
    });
    return () => clearTimeout(timer);
  }, [replyTo, editing]);

  // Typing with nothing selected goes to the message box.
  useEffect(() => {
    const catchKey = (event: globalThis.KeyboardEvent) => {
      if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
      if (document.activeElement === document.body) input.current?.focus();
    };
    window.addEventListener("keydown", catchKey);
    return () => window.removeEventListener("keydown", catchKey);
  }, []);

  useEffect(() => {
    if (!editing) useDrafts.getState().setDraft(id, text);
  }, [id, text, editing]);

  // Leaving the chat mid-sentence must not leave "typing…" behind.
  useEffect(() => () => {
    if (lastSignal.current) signalTyping(id, false);
  }, [id]);

  const stopTyping = () => {
    if (lastSignal.current) signalTyping(id, false);
    lastSignal.current = 0;
  };

  const change = (value: string) => {
    setText(value);
    if (editing) return;
    if (!value.trim()) return stopTyping();
    if (Date.now() - lastSignal.current < TYPING_REPEAT) return;
    lastSignal.current = Date.now();
    signalTyping(id, true);
  };

  const submit = () => {
    if (!ready) return;
    const content = text.trim();
    stopTyping();
    if (editing) {
      if (content !== editing.content) saveEdit({ id: editing.id, content });
      return onCancel();
    }
    onSend(content);
    setText("");
    input.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape" && (replyTo || editing)) return onCancel();
    if (event.key === "ArrowUp" && !text && !editing) {
      const last = allMessages(client.getQueryData<Pages>(messagesKey(id))).findLast(
        (m) => m.sender.id === myId && m.type === "message" && !m.deletedAt && m.content,
      );
      if (last) {
        event.preventDefault();
        edit(last);
      }
      return;
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    // On a phone keyboard, Enter is the only way to start a new line.
    const sends = event.ctrlKey || event.metaKey || (enterSends && finePointer());
    if (!sends) return;
    event.preventDefault();
    submit();
  };

  const insert = (emoji: string) => {
    const element = input.current;
    const [start, end] = [element?.selectionStart ?? text.length, element?.selectionEnd ?? text.length];
    change(text.slice(0, start) + emoji + text.slice(end));
    requestAnimationFrame(() => element?.setSelectionRange(start + emoji.length, start + emoji.length));
  };

  if (recorder.recording) {
    return (
      <div className="border-t border-line bg-surface">
      <Bar>
        <IconButton icon={Trash2} label={t("discardRecording")} onClick={recorder.cancel} className="text-danger" />
        <p role="status" className="flex h-11 flex-1 items-center justify-center gap-2.5 text-sm">
          <span className="animate-shimmer size-2.5 rounded-full bg-danger" aria-hidden />
          {t("recording")}
          <span className="ltr-isolate w-12 font-medium tabular-nums">{duration(recorder.seconds)}</span>
        </p>
        <SendButton
          label={t("sendRecording")}
          onClick={async () => {
            const voice = await recorder.finish();
            if (voice) onSend("", voice);
          }}
        />
      </Bar>
      </div>
    );
  }

  return (
    <div className="border-t border-line bg-surface">
      {(replyTo || editing) && (
        <div className="mx-auto flex max-w-4xl items-center gap-2 ps-5 pe-3 pt-2.5 md:px-6">
          <div className="min-w-0 flex-1 rounded-xl bg-brand-soft/60 px-3.5 py-2 text-[0.83rem]">
            <p className="font-medium text-lamp-text">
              {editing ? t("editing") : t("replyingTo", { name: replyTo!.sender.id === myId ? t("you") : replyTo!.sender.fullName })}
            </p>
            <Cut className="text-ink-2">{previewText((editing ?? replyTo)!, myId, t)}</Cut>
          </div>
          <IconButton icon={X} label={t("cancel")} onClick={onCancel} />
        </div>
      )}
      {files.length > 0 && !editing && (
        <ul className="mx-auto flex max-w-4xl gap-2 overflow-x-auto px-4 pt-3 md:px-6">
          {files.map((file, i) => <Chosen key={`${file.file.name}-${i}`} item={file} onRemove={() => onRemoveFile(i)} />)}
        </ul>
      )}
      <Bar>
        {!editing && (
          <>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                onFiles([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <IconButton icon={Paperclip} label={t("attach")} />
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content side="top" align="start" sideOffset={10} collisionPadding={12} className={MENU}>
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={() => picker.current?.click()}>
                    <FileText className="size-4.5" aria-hidden /> {t("attachFiles")}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item className={MENU_ITEM} onSelect={onContact}>
                    <Contact className="size-4.5" aria-hidden /> {t("contactCard")}
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </>
        )}
        <div className="flex min-w-0 flex-1 items-end rounded-3xl bg-canvas focus-within:ring-2 focus-within:ring-lamp/60">
          <textarea
            ref={input}
            rows={1}
            dir={directionOf(text)}
            value={text}
            maxLength={MAX_LENGTH}
            onChange={(event) => change(event.target.value)}
            onKeyDown={onKeyDown}
            onBlur={stopTyping}
            onPaste={(event) => {
              const pasted = [...event.clipboardData.files];
              if (!pasted.length || editing) return;
              event.preventDefault();
              onFiles(pasted);
            }}
            placeholder={t("messagePlaceholder")}
            aria-label={t("messagePlaceholder")}
            className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent ps-4 py-2.75 text-[0.95rem] leading-snug outline-none placeholder:text-ink-3"
          />
          <Popover.Root open={picking} onOpenChange={setPicking}>
            <Popover.Trigger asChild>
              <button type="button" aria-label={t("emoji")} title={t("emoji")} className="grid size-11 shrink-0 place-items-center rounded-full text-ink-3 hover:text-ink">
                <Smile className="size-5" aria-hidden />
              </button>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content side="top" align="end" sideOffset={10} collisionPadding={12} className={cx(MENU, "p-0")} onCloseAutoFocus={(event) => { event.preventDefault(); input.current?.focus(); }}>
                <EmojiPicker onPick={insert} />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        </div>
        {ready || editing || !canRecord() ? (
          <SendButton label={t(editing ? "save" : "send")} disabled={!ready} onClick={submit} icon={editing ? "check" : "arrow"} />
        ) : (
          <IconButton
            icon={Mic}
            label={t("recordVoice")}
            className="size-11 rounded-full"
            onClick={async () => {
              if (!(await recorder.start())) toast.error(t("micDenied"));
            }}
          />
        )}
      </Bar>
    </div>
  );
}

const Bar = ({ children }: { children: ReactNode }) => (
  <div className="pb-safe mx-auto flex w-full max-w-4xl items-end gap-1.5 bg-surface px-2 pt-2 md:px-5 md:pt-3 md:pb-3">{children}</div>
);

interface SendButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  icon?: "arrow" | "check";
}

function SendButton({ label, onClick, disabled, icon = "arrow" }: SendButtonProps) {
  const Icon = icon === "check" ? Check : ArrowUp;
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-full bg-brand text-brand-ink transition-colors hover:bg-brand-strong disabled:opacity-45">
      <Icon className="size-5" aria-hidden />
    </button>
  );
}

function Chosen({ item, onRemove }: { item: OutgoingFile; onRemove: () => void }) {
  const t = useT();
  // The address exists only while the picture is on screen.
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(item.file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [item.file],
  );
  return (
    <li className="relative shrink-0">
      {item.kind === "image" ? (
        <img ref={show} alt={item.file.name} className="size-20 rounded-xl object-cover" />
      ) : (
        <span className="flex h-20 w-40 items-center gap-2 rounded-xl bg-canvas px-3 text-xs">
          <FileText className="size-6 shrink-0 text-ink-3" aria-hidden />
          <span className="line-clamp-3 break-all"><bdi>{item.file.name}</bdi></span>
        </span>
      )}
      <button type="button" onClick={onRemove} aria-label={t("removeFile", { name: item.file.name })} className="absolute end-1 top-1 grid size-7 place-items-center rounded-full bg-[#0b1524]/75 text-white hover:bg-[#0b1524]">
        <X className="size-4" aria-hidden />
      </button>
    </li>
  );
}
