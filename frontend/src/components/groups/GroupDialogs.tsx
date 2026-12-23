import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { useT } from "../../i18n";
import { errorText } from "../../lib/api";
import { useAddMembers, useCreateGroup, useUpdateGroup } from "../../queries/conversations";
import { useFriends } from "../../queries/friends";
import type { Conversation, Friend } from "../../types";
import { Avatar } from "../ui/Avatar";
import { Button, Empty, Field } from "../ui/controls";
import { Dialog } from "../ui/overlays";
import { PeoplePicker } from "../ui/PeoplePicker";

const optionOf = (friend: Friend) => ({
  id: friend.id, title: friend.fullName, detail: `@${friend.username}`, avatar: <Avatar user={friend} size="sm" online={friend.online} />,
});
const fail = (error: unknown) => toast.error(errorText(error));

interface DialogState {
  open: boolean;
  onClose: () => void;
}

export function NewGroupDialog({ open, onClose }: DialogState) {
  const t = useT();
  return <Dialog open={open} onClose={onClose} title={t("newGroup")}>{open && <NewGroupForm onClose={onClose} />}</Dialog>;
}

function NewGroupForm({ onClose }: { onClose: () => void }) {
  const t = useT();
  const navigate = useNavigate();
  const { data } = useFriends();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const { mutate, isPending } = useCreateGroup();

  if (data && !data.friends.length) {
    return (
      <Empty title={t("noFriendsTitle")} body={t("noFriendsBody")}>
        <Button onClick={() => { onClose(); navigate("/friends"); }}>{t("addFriend")}</Button>
      </Empty>
    );
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    mutate({ name: name.trim(), description: description.trim(), memberIds }, {
      onSuccess: ({ conversation }) => { onClose(); navigate(`/c/${conversation.id}`); },
      onError: fail,
    });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label={t("groupName")} value={name} onChange={(event) => setName(event.target.value)} maxLength={50} required dir="auto" />
      <Field label={t("groupDescription")} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={200} dir="auto" />
      <PeoplePicker label={t("chooseFriends")} options={(data?.friends ?? []).map(optionOf)} chosen={memberIds} onChange={setMemberIds} max={99} />
      <Button type="submit" busy={isPending} disabled={!name.trim() || !memberIds.length} className="w-full">{t("createGroup")}</Button>
    </form>
  );
}

export function EditGroupDialog({ group, open, onClose }: DialogState & { group: Conversation }) {
  const t = useT();
  const { mutate, isPending } = useUpdateGroup();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    mutate({ id: group.id, name: String(form.get("name")).trim(), description: String(form.get("description")).trim() }, { onSuccess: onClose, onError: fail });
  };
  return (
    <Dialog open={open} onClose={onClose} title={t("editGroup")}>
      <form onSubmit={submit} className="space-y-4">
        <Field name="name" label={t("groupName")} defaultValue={group.name} maxLength={50} required dir="auto" />
        <Field name="description" label={t("groupDescription")} defaultValue={group.description} maxLength={200} dir="auto" />
        <Button type="submit" busy={isPending} className="w-full">{t("save")}</Button>
      </form>
    </Dialog>
  );
}

export function AddMembersDialog({ group, open, onClose }: DialogState & { group: Conversation }) {
  const t = useT();
  const { data } = useFriends();
  const [chosen, setChosen] = useState<string[]>([]);
  const { mutate, isPending } = useAddMembers();
  const options = (data?.friends ?? []).filter((f) => !group.members.some((m) => m.user.id === f.id)).map(optionOf);
  const close = () => { setChosen([]); onClose(); };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={t("addMembers")}
      footer={options.length > 0 && (
        <Button className="flex-1" busy={isPending} disabled={!chosen.length} onClick={() => mutate({ id: group.id, memberIds: chosen }, { onSuccess: close, onError: fail })}>
          {t("addMembers")}
        </Button>
      )}
    >
      {options.length ? <PeoplePicker label={t("chooseFriends")} options={options} chosen={chosen} onChange={setChosen} /> : <Empty title={t("noFriendsToAdd")} />}
    </Dialog>
  );
}
