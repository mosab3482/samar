import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { t } from "../i18n";
import { removeMessage, upsertConversation, type Pages } from "../lib/messageCache";
import { sessionEnded } from "../queries/auth";
import { CONVERSATIONS } from "../queries/conversations";
import { messagesKey, replaceMessage, storeMessage } from "../queries/messages";
import { useConnection, useTyping } from "../stores/session";
import type { Conversation, FriendRequest, FriendsData, Me, Message } from "../types";
import { attachCalls } from "./call";
import { notify, playSound } from "./notify";
import { closeSocket, openSocket } from "./socket";

const QUERY_OF_TOPIC = { conversations: "conversations", friends: "friends", me: "me", statuses: "statuses" } as const;

/** Keeps the caches in step with the server for as long as someone is signed in. */
export function useRealtime(me: Me) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const openId = useRef<string | null>(null);

  useEffect(() => {
    openId.current = /^\/c\/([a-f\d]{24})/.exec(pathname)?.[1] ?? null;
  }, [pathname]);

  useEffect(() => {
    const socket = openSocket();
    const { setOnline } = useConnection.getState();
    const { setTyping } = useTyping.getState();
    let connectedBefore = false;
    let lostConnection: ReturnType<typeof setTimeout>;

    const patchList = (change: (list: Conversation[]) => Conversation[]) =>
      client.setQueryData<Conversation[]>(CONVERSATIONS, (list) => list && change(list));
    const isReading = (id: string) => openId.current === id && !document.hidden;

    socket.on("connect", () => {
      clearTimeout(lostConnection);
      setOnline(true);
      // Events sent while the connection was down are gone, so ask for the current state.
      if (connectedBefore) {
        for (const key of ["conversations", "friends", "messages", "pins", "statuses"]) client.invalidateQueries({ queryKey: [key] });
      }
      connectedBefore = true;
    });

    const lost = () => {
      clearTimeout(lostConnection);
      lostConnection = setTimeout(() => setOnline(false), 1500);
    };
    socket.on("disconnect", (reason) => {
      lost();
      // The server closes connections when sessions are renewed. This browser may still have a valid one.
      if (reason === "io server disconnect") socket.connect();
    });
    socket.on("connect_error", (error) => {
      if (error.message === "UNAUTHORIZED") sessionEnded(client);
      else lost();
    });

    socket.on("message:new", ({ message }: { message: Message }) => {
      const mine = message.sender.id === me.id;
      const reading = isReading(message.conversationId);
      setTyping(message.conversationId, message.sender.id, false);
      const conversation = client
        .getQueryData<Conversation[]>(CONVERSATIONS)
        ?.find((c) => c.id === message.conversationId);
      storeMessage(client, message, { mine, reading });
      if (!conversation) return void client.invalidateQueries({ queryKey: CONVERSATIONS });
      if (mine || message.type === "system" || conversation.muted) return;
      if (message.call && message.call.outcome !== "missed") return;
      if (!reading) playSound();
      notify(message, conversation, me.id, () => navigate(`/c/${conversation.id}`));
    });

    socket.on("message:updated", ({ message }: { message: Message }) => replaceMessage(client, message));

    socket.on("message:hidden", ({ conversationId, messageId }: { conversationId: string; messageId: string }) => {
      client.setQueryData<Pages>(messagesKey(conversationId), (data) => removeMessage(data, messageId));
      client.invalidateQueries({ queryKey: CONVERSATIONS });
    });

    socket.on("conversation:upsert", ({ conversation }: { conversation: Conversation }) =>
      client.setQueryData<Conversation[]>(CONVERSATIONS, (list) => upsertConversation(list, conversation)),
    );

    socket.on("conversation:removed", ({ conversationId }: { conversationId: string }) => {
      patchList((list) => list.filter((c) => c.id !== conversationId));
      if (openId.current === conversationId) {
        toast(t("removedFromGroup"));
        navigate("/");
      }
      client.removeQueries({ queryKey: messagesKey(conversationId) });
    });

    socket.on("conversation:pins", ({ conversationId, messages }: { conversationId: string; messages: Message[] }) =>
      client.setQueryData(["pins", conversationId], messages),
    );

    socket.on(
      "conversation:read",
      ({ conversationId, userId, readAt }: { conversationId: string; userId: string; readAt: string }) =>
        patchList((list) =>
          list.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  unread: userId === me.id ? 0 : c.unread,
                  members: c.members.map((m) => (m.user.id === userId ? { ...m, readAt } : m)),
                }
              : c,
          ),
        ),
    );

    socket.on("presence", ({ userId, online, lastSeenAt }: { userId: string; online: boolean; lastSeenAt: string | null }) => {
      patchList((list) =>
        list.map((c) => (c.peer?.id === userId ? { ...c, peer: { ...c.peer, online, lastSeenAt } } : c)),
      );
      client.setQueryData<FriendsData>(["friends"], (data) =>
        data && { ...data, friends: data.friends.map((f) => (f.id === userId ? { ...f, online, lastSeenAt } : f)) },
      );
    });

    socket.on("typing", ({ conversationId, userId, typing }: { conversationId: string; userId: string; typing: boolean }) =>
      setTyping(conversationId, userId, typing),
    );

    socket.on("friend:request", ({ user }: FriendRequest) => {
      playSound();
      toast(t("wantsToConnect", { name: user.fullName }), {
        action: { label: t("requests"), onClick: () => navigate("/friends") },
      });
    });

    socket.on("sync", ({ topics }: { topics: (keyof typeof QUERY_OF_TOPIC)[] }) => {
      for (const topic of topics) client.invalidateQueries({ queryKey: [QUERY_OF_TOPIC[topic]] });
      // Whoever becomes a friend, or stops being one, brings or takes their statuses.
      if (topics.includes("friends")) client.invalidateQueries({ queryKey: ["statuses"] });
    });

    const detachCalls = attachCalls(socket);

    return () => {
      detachCalls();
      // Closing also reports a lost connection, so the timer is cleared last.
      closeSocket();
      clearTimeout(lostConnection);
    };
  }, [me.id, client, navigate]);
}

/** Shows the number of unread chats in the tab title. */
export function useUnreadTitle(conversations: Conversation[] | undefined, appName: string) {
  const count = (conversations ?? []).filter((c) => c.unread > 0 && !c.muted).length;
  useEffect(() => {
    document.title = count ? `(${count}) ${appName}` : appName;
  }, [count, appName]);
}
