import { useState } from "react";
import { cx } from "../../lib/cx";
import { useT } from "../../i18n";
import { useMe } from "../../queries/auth";
import { useFriends } from "../../queries/friends";
import type { Conversation, PublicUser } from "../../types";
import { PersonActions } from "../friends/PersonActions";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/controls";
import { Cut } from "../ui/Cut";
import { Dialog } from "../ui/overlays";
import { PeoplePicker } from "../ui/PeoplePicker";

/** Someone passed on in a chat, with the next step right on the card. */
export function ContactCard({ user, mine }: { user: PublicUser; mine: boolean }) {
  return (
    <div className={cx("m-1.5 mb-0 w-60 max-w-full rounded-xl p-3", mine ? "bg-mine-well" : "bg-theirs-well")}>
      <div className="flex items-center gap-3">
        <Avatar user={user} />
        <span className="min-w-0 flex-1">
          <Cut className="font-medium">{user.fullName}</Cut>
          <span className="block w-fit max-w-full truncate text-xs opacity-80 ltr-isolate">@{user.username}</span>
        </span>
      </div>
      <div className="mt-2.5"><PersonActions user={user} className="w-full" /></div>
    </div>
  );
}

/** Chooses whose cards go into the open chat. */
export function ContactPicker({ open, conversation, onClose, onSend }: { open: boolean; conversation: Conversation; onClose: () => void; onSend: (people: PublicUser[]) => void }) {
  const t = useT();
  const me = useMe();
  const { data } = useFriends();
  const [chosen, setChosen] = useState<string[]>([]);
  const friends: PublicUser[] = (data?.friends ?? []).filter((friend) => friend.id !== conversation.peer?.id);
  // In a group there may be people who do not have you yet.
  const people = conversation.type === "group" ? [me, ...friends] : friends;
  const close = () => {
    setChosen([]);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={t("contactCard")}
      footer={<Button className="flex-1" disabled={!chosen.length} onClick={() => { onSend(people.filter((person) => chosen.includes(person.id))); close(); }}>{chosen.length ? t("sendTo", { n: chosen.length }) : t("send")}</Button>}
    >
      <PeoplePicker
        label={t("chooseContact")}
        max={5}
        chosen={chosen}
        onChange={setChosen}
        options={people.map((person) => ({ id: person.id, title: person.id === me.id ? t("you") : person.fullName, detail: `@${person.username}`, avatar: <Avatar user={person} size="sm" /> }))}
      />
    </Dialog>
  );
}
