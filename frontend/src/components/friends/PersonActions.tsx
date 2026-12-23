import { Check, Clock, MessageCircle, UserPlus } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useT } from "../../i18n";
import { errorText } from "../../lib/api";
import type { PersonQuery } from "../../lib/text";
import { useConversations } from "../../queries/conversations";
import { useAcceptRequest, useRelation, useSendRequest } from "../../queries/friends";
import type { PublicUser } from "../../types";
import { Button } from "../ui/controls";

const fail = (error: unknown) => toast.error(errorText(error));

/** The one thing you can do next with someone: ask, accept, write or wait. */
export function PersonActions({ user, person = { username: user.username }, className }: { user: PublicUser; person?: PersonQuery; className?: string }) {
  const t = useT();
  const navigate = useNavigate();
  const { relation, requestId } = useRelation(user.id);
  const { data: conversations } = useConversations();
  const ask = useSendRequest();
  const accept = useAcceptRequest();

  if (relation === "self") return <p className="text-sm opacity-80">{t("thisIsYou")}</p>;
  if (relation === "sent") {
    return <p className="flex min-h-11 items-center gap-2 text-sm opacity-80"><Clock className="size-4" aria-hidden /> {t("outgoing")}</p>;
  }
  if (relation === "friend") {
    const chat = conversations?.find((c) => c.peer?.id === user.id);
    return <Button variant="soft" icon={MessageCircle} disabled={!chat} className={className} onClick={() => navigate(`/c/${chat!.id}`)}>{t("message")}</Button>;
  }
  if (relation === "received") {
    return <Button icon={Check} busy={accept.isPending} className={className} onClick={() => accept.mutate(requestId!, { onSuccess: () => toast.success(t("nowFriends")), onError: fail })}>{t("accept")}</Button>;
  }
  return (
    <Button
      icon={UserPlus}
      busy={ask.isPending}
      className={className}
      onClick={() =>
        ask.mutate(person, {
          onSuccess: ({ status }) => toast.success(status === "accepted" ? t("nowFriends") : t("requestSent", { name: user.fullName })),
          onError: fail,
        })
      }
    >
      {t("addPerson")}
    </Button>
  );
}
