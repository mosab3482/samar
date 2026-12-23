import { createContext, useContext } from "react";
import type { Attachment, CallKind, Message } from "../../types";

/** What a message bubble can ask the chat to do. Stable, so new messages do not redraw old ones. */
export interface ChatActions {
  myId: string;
  isGroup: boolean;
  isAdmin: boolean;
  canSend: boolean;
  jumpTo: (messageId: string) => void;
  reply: (message: Message) => void;
  edit: (message: Message) => void;
  react: (message: Message, emoji: string) => void;
  /** Missing in groups and wherever writing is not possible. */
  call?: (kind: CallKind) => void;
  /** Missing where there is no other conversation to forward to. */
  forward?: (message: Message) => void;
  remove: (message: Message) => void;
  pin: (message: Message, on: boolean) => void;
  copy: (message: Message) => void;
  retry: (message: Message) => void;
  discard: (message: Message) => void;
  openPhoto: (photo: Attachment) => void;
}

export const ChatContext = createContext<ChatActions | null>(null);

export function useChat(): ChatActions {
  const actions = useContext(ChatContext);
  if (!actions) throw new Error("useChat needs a ChatContext");
  return actions;
}
