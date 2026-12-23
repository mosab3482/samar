import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { Message, PublicUser, Status, StatusFeed, StatusStyle } from "../types";
import type { OutgoingFile } from "./messages";
import { storeMessage } from "./messages";

const STATUSES = ["statuses"] as const;

/** Live events report new statuses. Asking again now and then lets the old ones disappear. */
export const useStatuses = () =>
  useQuery({
    queryKey: STATUSES,
    queryFn: async () => (await api.get<StatusFeed>("/statuses")).data,
    refetchInterval: 5 * 60_000,
  });

export const useStatusViewers = (id: string | null) =>
  useQuery({
    queryKey: [...STATUSES, "viewers", id],
    queryFn: async () => (await api.get<{ viewers: { user: PublicUser; at: string }[] }>(`/statuses/${id}/viewers`)).data.viewers,
    enabled: id !== null,
    staleTime: 0,
  });

function useStatusMutation<Input, Output = unknown>(send: (input: Input) => Promise<{ data: Output }>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => (await send(input)).data,
    onSuccess: () => client.invalidateQueries({ queryKey: STATUSES }),
  });
}

export const usePostStatus = () =>
  useStatusMutation(({ photo, ...status }: { text: string; style: StatusStyle; photo: OutgoingFile | null }) => {
    if (!photo) return api.post<{ status: Status }>("/statuses", status);
    const form = new FormData();
    form.append("payload", JSON.stringify({ ...status, width: photo.width, height: photo.height }));
    form.append("files", photo.file, photo.file.name);
    return api.post<{ status: Status }>("/statuses", form);
  });
export const useDeleteStatus = () => useStatusMutation((id: string) => api.delete(`/statuses/${id}`));

/** Marked here at once. The server tells the owner. */
export function useViewStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/statuses/${id}/view`),
    onMutate: (id) =>
      client.setQueryData<StatusFeed>(STATUSES, (feed) =>
        feed && {
          ...feed,
          friends: feed.friends.map((friend) => ({
            ...friend,
            items: friend.items.map((item) => (item.id === id ? { ...item, seen: true } : item)),
          })),
        },
      ),
  });
}

export function useReplyToStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, content }: { id: string; content: string }) =>
      (await api.post<{ message: Message }>(`/statuses/${id}/reply`, { content })).data.message,
    onSuccess: (message) => storeMessage(client, message, { mine: true, reading: true }),
  });
}
