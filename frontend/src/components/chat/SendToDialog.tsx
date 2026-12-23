import { useState } from "react";
import { toast } from "sonner";
import { useT } from "../../i18n";
import { titleOf } from "../../lib/text";
import { useConversations } from "../../queries/conversations";
import { useForward, useShareContact } from "../../queries/messages";
import type { Message, PublicUser } from "../../types";
import { ConversationAvatar } from "../ui/Avatar";
import { Button } from "../ui/controls";
import { Dialog } from "../ui/overlays";
import { PeoplePicker } from "../ui/PeoplePicker";

interface Props {
  open: boolean;
  title: string;
  busy: boolean;
  onSend: (conversationIds: string[], done: () => void) => void;
  onClose: () => void;
}

/** Chooses the chats that something is sent to. */
function SendToDialog({ open, title, busy, onSend, onClose }: Props) {
  const t = useT();
  const { data: conversations = [] } = useConversations();
  const [chosen, setChosen] = useState<string[]>([]);
  const close = () => {
    setChosen([]);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      footer={<Button className="flex-1" busy={busy} disabled={!chosen.length} onClick={() => onSend(chosen, close)}>{chosen.length ? t("sendTo", { n: chosen.length }) : t("send")}</Button>}
    >
      <PeoplePicker
        label={t("chats")}
        max={10}
        chosen={chosen}
        onChange={setChosen}
        options={conversations.filter((c) => c.canSend).map((c) => ({ id: c.id, title: titleOf(c), avatar: <ConversationAvatar conversation={c} size="sm" /> }))}
      />
    </Dialog>
  );
}

export function ForwardDialog({ message, onClose }: { message: Message | null; onClose: () => void }) {
  const t = useT();
  const { mutate, isPending } = useForward();
  return (
    <SendToDialog
      open={Boolean(message)}
      title={t("forwardTo")}
      busy={isPending}
      onClose={onClose}
      onSend={(conversationIds, done) =>
        message && mutate({ id: message.id, conversationIds }, { onSuccess: () => { toast.success(t("forwardDone")); done(); } })
      }
    />
  );
}

export function ShareFriendDialog({ person, onClose }: { person: PublicUser | null; onClose: () => void }) {
  const t = useT();
  const { mutate, isPending } = useShareContact();
  return (
    <SendToDialog
      open={Boolean(person)}
      title={t("shareFriendTitle", { name: person?.fullName ?? "" })}
      busy={isPending}
      onClose={onClose}
      onSend={(conversationIds, done) =>
        person && mutate({ contactId: person.id, conversationIds }, { onSuccess: () => { toast.success(t("shareDone")); done(); } })
      }
    />
  );
}
