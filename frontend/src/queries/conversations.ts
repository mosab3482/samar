import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { sortConversations } from "../lib/messageCache";
import type { Attachment, Conversation, Message } from "../types";

export const CONVERSATIONS = ["conversations"] as const;

export const useConversations = () =>
  useQuery({
    queryKey: CONVERSATIONS,
    queryFn: async () =>
      sortConversations((await api.get<{ conversations: Conversation[] }>("/conversations")).data.conversations),
  });

export type Settings = Partial<Pick<Conversation, "muted" | "archived" | "pinned">>;

export function useConversationSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, settings }: { id: string; settings: Settings }) =>
      api.patch(`/conversations/${id}/settings`, settings),
    // Shown at once. If the server refuses, the refetch brings the truth back.
    onMutate: ({ id, settings }) =>
      client.setQueryData<Conversation[]>(CONVERSATIONS, (list) =>
        list && sortConversations(list.map((c) => (c.id === id ? { ...c, ...settings } : c))),
      ),
    onError: () => client.invalidateQueries({ queryKey: CONVERSATIONS }),
  });
}

function useGroupMutation<Input, Output = unknown>(send: (input: Input) => Promise<{ data: Output }>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => (await send(input)).data,
    onSuccess: () => client.invalidateQueries({ queryKey: CONVERSATIONS }),
  });
}

export const useCreateGroup = () =>
  useGroupMutation((input: { name: string; description: string; memberIds: string[] }) =>
    api.post<{ conversation: Conversation }>("/conversations/groups", input),
  );
export const useUpdateGroup = () =>
  useGroupMutation(({ id, ...changes }: { id: string; name: string; description: string }) =>
    api.patch(`/conversations/${id}`, changes),
  );
export const useGroupAvatar = () =>
  useGroupMutation(({ id, picture }: { id: string; picture: Blob }) => {
    const form = new FormData();
    form.append("avatar", picture, "avatar");
    return api.put(`/conversations/${id}/avatar`, form);
  });
export const useAddMembers = () =>
  useGroupMutation(({ id, memberIds }: { id: string; memberIds: string[] }) =>
    api.post(`/conversations/${id}/members`, { memberIds }),
  );
export const useRemoveMember = () =>
  useGroupMutation(({ id, userId }: { id: string; userId: string }) =>
    api.delete(`/conversations/${id}/members/${userId}`),
  );
export const useSetRole = () =>
  useGroupMutation(({ id, userId, role }: { id: string; userId: string; role: "admin" | "member" }) =>
    api.patch(`/conversations/${id}/members/${userId}`, { role }),
  );
export const useLeaveGroup = () => useGroupMutation((id: string) => api.post(`/conversations/${id}/leave`));

export const useMedia = (id: string, kind: Attachment["kind"]) =>
  useQuery({
    queryKey: ["media", id, kind],
    queryFn: async () =>
      (await api.get<{ messages: Message[] }>(`/conversations/${id}/media`, { params: { kind } })).data.messages,
    staleTime: 0,
  });

export const usePins = (id: string) =>
  useQuery({
    queryKey: ["pins", id],
    queryFn: async () => (await api.get<{ messages: Message[] }>(`/conversations/${id}/pins`)).data.messages,
  });

export const useSearch = (q: string, conversationId?: string) =>
  useQuery({
    queryKey: ["search", conversationId ?? "all", q],
    queryFn: async ({ signal }) =>
      (await api.get<{ messages: Message[] }>("/search", { params: { q, conversationId }, signal })).data.messages,
    enabled: q.length > 0,
    staleTime: 0,
  });
