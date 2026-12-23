import { infiniteQueryOptions, useInfiniteQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { api, errorText } from "../lib/api";
import { addMessage, allMessages, receiveInList, updateMessage, type Pages } from "../lib/messageCache";
import { useOutbox } from "../stores/session";
import type { Attachment, Conversation, Me, Message, MessagePage, PublicUser, Quote } from "../types";
import { CONVERSATIONS } from "./conversations";

export const messagesKey = (conversationId: string) => ["messages", conversationId] as const;

const fetchPage = async (id: string, cursor: string | null, through?: string) =>
  (await api.get<MessagePage>(`/conversations/${id}/messages`, { params: { cursor: cursor ?? undefined, through } })).data;

const historyOptions = (conversationId: string) =>
  infiniteQueryOptions({
    queryKey: messagesKey(conversationId),
    queryFn: ({ pageParam }) => fetchPage(conversationId, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    staleTime: Infinity,
  });

export const useMessages = (conversationId: string) => useInfiniteQuery(historyOptions(conversationId));

/** Loads history back to a message, if it is not loaded yet. Resolves false when it cannot be reached. */
export function useReachMessage(conversationId: string) {
  const client = useQueryClient();
  return useCallback(
    async (messageId: string): Promise<boolean> => {
      const key = messagesKey(conversationId);
      const data = await client.ensureInfiniteQueryData(historyOptions(conversationId));
      if (allMessages(data).some((m) => m.id === messageId)) return true;
      const cursor = data.pages.at(-1)?.nextCursor;
      if (!cursor) return false;
      try {
        const page = await fetchPage(conversationId, cursor, messageId);
        client.setQueryData<Pages>(key, (now) =>
          now && now.pages.at(-1)?.nextCursor === cursor
            ? { pages: [...now.pages, page], pageParams: [...now.pageParams, cursor] }
            : now,
        );
        return true;
      } catch {
        return false;
      }
    },
    [client, conversationId],
  );
}

/** Puts a message from the server into every cache that shows it. */
export function storeMessage(client: QueryClient, message: Message, options: { mine: boolean; reading: boolean }) {
  client.setQueryData<Pages>(messagesKey(message.conversationId), (data) => addMessage(data, message));
  client.setQueryData<Conversation[]>(CONVERSATIONS, (list) => receiveInList(list, message, options));
}

export function replaceMessage(client: QueryClient, message: Message) {
  client.setQueryData<Pages>(messagesKey(message.conversationId), (data) => updateMessage(data, message));
  client.setQueryData<Conversation[]>(CONVERSATIONS, (list) =>
    list?.map((c) => (c.lastMessage?.id === message.id ? { ...c, lastMessage: message } : c)),
  );
}

export interface OutgoingFile {
  file: File;
  kind: Attachment["kind"];
  width?: number;
  height?: number;
  duration?: number;
  waveform?: number[];
}

export interface Outgoing {
  content: string;
  replyTo?: Quote | null;
  files?: OutgoingFile[];
  contact?: PublicUser;
}

// The files behind messages in the outbox. They cannot live in the store because they are not plain data.
const pendingFiles = new Map<string, OutgoingFile[]>();

export function useSend(conversationId: string, me: Me) {
  const client = useQueryClient();

  const deliver = useCallback(
    async (message: Message) => {
      const clientId = message.clientId!;
      const files = pendingFiles.get(clientId) ?? [];
      const payload = {
        content: message.content,
        clientId,
        replyTo: message.replyTo?.id,
        contactId: message.contact?.id,
        files: files.map(({ kind, width, height, duration, waveform }) => ({
          voice: kind === "voice" || undefined, width, height, duration, waveform,
        })),
      };
      let body: FormData | typeof payload = payload;
      if (files.length) {
        body = new FormData();
        body.append("payload", JSON.stringify(payload));
        for (const { file } of files) body.append("files", file, file.name);
      }
      try {
        const { data } = await api.post<{ message: Message }>(`/conversations/${message.conversationId}/messages`, body);
        storeMessage(client, data.message, { mine: true, reading: true });
        useOutbox.getState().remove(clientId);
        pendingFiles.delete(clientId);
        message.attachments.forEach((a) => a.localUrl && URL.revokeObjectURL(a.localUrl));
      } catch (error) {
        useOutbox.getState().mark(clientId, "failed");
        toast.error(errorText(error));
      }
    },
    [client],
  );

  const send = useCallback(
    ({ content, replyTo = null, files = [], contact }: Outgoing) => {
      const clientId = crypto.randomUUID();
      if (files.length) pendingFiles.set(clientId, files);
      const message: Message = {
        id: clientId, clientId, conversationId, type: "message", content, replyTo,
        sender: { id: me.id, fullName: me.fullName, username: me.username, avatar: me.avatar, bio: me.bio },
        attachments: files.map(({ file, kind, width, height, duration, waveform }, i) => ({
          id: `${clientId}-${i}`, kind, name: file.name, mime: file.type, size: file.size,
          width, height, duration, waveform, localUrl: URL.createObjectURL(file),
        })),
        reactions: [], system: null, contact: contact ?? null, status: null, call: null, forwarded: false, editedAt: null, deletedAt: null,
        createdAt: new Date().toISOString(), delivery: "sending",
      };
      useOutbox.getState().add(message);
      void deliver(message);
    },
    [conversationId, me, deliver],
  );

  const retry = useCallback(
    (message: Message) => {
      useOutbox.getState().mark(message.clientId!, "sending");
      void deliver(message);
    },
    [deliver],
  );

  const discard = useCallback((message: Message) => {
    pendingFiles.delete(message.clientId!);
    useOutbox.getState().remove(message.clientId!);
  }, []);

  return { send, retry, discard };
}

function useMessageMutation<Input>(send: (input: Input) => Promise<{ data: { message: Message } }>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: send,
    onSuccess: ({ data }) => replaceMessage(client, data.message),
    onError: (error) => toast.error(errorText(error)),
  });
}

export const useEditMessage = () =>
  useMessageMutation(({ id, content }: { id: string; content: string }) => api.patch(`/messages/${id}`, { content }));
export const useReact = () =>
  useMessageMutation(({ id, emoji }: { id: string; emoji: string | null }) =>
    emoji ? api.put(`/messages/${id}/reaction`, { emoji }) : api.delete(`/messages/${id}/reaction`),
  );

const useAction = <Input>(send: (input: Input) => Promise<unknown>) =>
  useMutation({ mutationFn: send, onError: (error) => toast.error(errorText(error)) });

// These three change nothing here directly: the server answers with an event that updates every open window.
export const useDeleteMessage = () =>
  useAction(({ id, scope }: { id: string; scope: "me" | "everyone" }) =>
    api.delete(`/messages/${id}`, { params: { scope } }),
  );
export const usePinMessage = () =>
  useAction(({ message, on }: { message: Message; on: boolean }) => {
    const path = `/conversations/${message.conversationId}/pins/${message.id}`;
    return on ? api.put(path) : api.delete(path);
  });
/** Sends someone's card to several chats. */
export const useShareContact = () =>
  useAction(({ contactId, conversationIds }: { contactId: string; conversationIds: string[] }) =>
    Promise.all(
      conversationIds.map((id) =>
        api.post(`/conversations/${id}/messages`, { contactId, clientId: crypto.randomUUID() }),
      ),
    ),
  );
export const useForward = () =>
  useAction(({ id, conversationIds }: { id: string; conversationIds: string[] }) =>
    api.post(`/messages/${id}/forward`, { conversationIds }),
  );
