import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { PersonQuery } from "../lib/text";
import type { Conversation, FriendRequest, FriendsData, PublicUser, Relation } from "../types";
import { useMe } from "./auth";

export const useFriends = () =>
  useQuery({ queryKey: ["friends"], queryFn: async () => (await api.get<FriendsData>("/friends")).data });

/** Every change to friendships can also change who may write to whom. */
function useFriendMutation<Input, Output>(send: (input: Input) => Promise<{ data: Output }>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input) => (await send(input)).data,
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["friends"] });
      client.invalidateQueries({ queryKey: ["conversations"] });
    },
  });
}

type RequestResult =
  | { status: "pending"; request: FriendRequest }
  | { status: "accepted"; conversation: Conversation };

export const useSendRequest = () =>
  useFriendMutation((person: PersonQuery) => api.post<RequestResult>("/friends/requests", person));

/** Looks one person up. Nothing is sent to them. */
export const useFindPerson = (person: PersonQuery | null) =>
  useQuery({
    queryKey: ["person", person],
    queryFn: async () =>
      (await api.get<{ user: PublicUser; relation: Relation }>("/friends/find", { params: person })).data,
    enabled: person !== null,
    retry: false,
    gcTime: 0,
  });

/** What someone is to me right now, from the lists that live events keep fresh. */
export function useRelation(userId: string): { relation: Relation; requestId?: string } {
  const me = useMe();
  const { data } = useFriends();
  if (userId === me.id) return { relation: "self" };
  if (data?.friends.some((friend) => friend.id === userId)) return { relation: "friend" };
  const received = data?.incoming.find((request) => request.user.id === userId);
  if (received) return { relation: "received", requestId: received.id };
  return { relation: data?.outgoing.some((request) => request.user.id === userId) ? "sent" : "none" };
}
export const useAcceptRequest = () =>
  useFriendMutation((id: string) => api.post<{ conversation: Conversation }>(`/friends/requests/${id}/accept`));
export const useDropRequest = () => useFriendMutation((id: string) => api.delete(`/friends/requests/${id}`));
export const useRemoveFriend = () => useFriendMutation((userId: string) => api.delete(`/friends/${userId}`));
export const useBlock = () =>
  useFriendMutation(({ userId, on }: { userId: string; on: boolean }) =>
    on ? api.post(`/users/${userId}/block`) : api.delete(`/users/${userId}/block`),
  );
