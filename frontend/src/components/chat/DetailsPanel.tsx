import { Ban, Bell, BellOff, EllipsisVertical, FileText, Image, LogOut, Mic, Pencil, Share2, UserMinus, UserPlus } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { useState } from "react";
import { toast } from "sonner";
import { useLang, useT } from "../../i18n";
import { errorText, fileUrl, sourceOf } from "../../lib/api";
import { coversChat } from "../../lib/layout";
import { titleOf } from "../../lib/text";
import { duration, lastSeenText, listTime } from "../../lib/time";
import { useConversationSettings, useGroupAvatar, useLeaveGroup, useMedia, useRemoveMember, useSetRole } from "../../queries/conversations";
import { useBlock, useRemoveFriend } from "../../queries/friends";
import type { Attachment, Conversation, Member } from "../../types";
import { AddMembersDialog, EditGroupDialog } from "../groups/GroupDialogs";
import { Avatar, ConversationAvatar } from "../ui/Avatar";
import { cx } from "../../lib/cx";
import { Button, Choice, Empty, IconButton, Spinner } from "../ui/controls";
import { Confirm, Dialog, MENU, MENU_ITEM } from "../ui/overlays";
import { PicturePicker } from "../ui/PicturePicker";
import { WallpaperPicker } from "../wallpaper/WallpaperPicker";
import { useChat } from "./context";
import { ShareFriendDialog } from "./SendToDialog";
import { SidePanel } from "./SidePanel";
import { Cut } from "../ui/Cut";

const fail = (error: unknown) => toast.error(errorText(error));
type Ask = "leave" | "block" | "unfriend" | null;

export function DetailsPanel({ conversation, onClose }: { conversation: Conversation; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { isAdmin, isGroup } = useChat();
  const [decorating, setDecorating] = useState(false);
  const [sharing, setSharing] = useState(false);
  const { peer, muted } = conversation;
  const [ask, setAsk] = useState<Ask>(null);
  const [editing, setEditing] = useState(false);
  const { mutate: setSettings } = useConversationSettings();
  const setAvatar = useGroupAvatar();
  const { mutate: leave } = useLeaveGroup();
  const { mutate: block } = useBlock();
  const { mutate: unfriend } = useRemoveFriend();
  const avatar = <ConversationAvatar conversation={conversation} size="lg" />;
  const blocked = conversation.sendBlocker === "BLOCKED_BY_ME";

  return (
    <SidePanel title={t("details")} onClose={onClose}>
      <div className="flex flex-col items-center pt-3 text-center">
        {isGroup && isAdmin ? (
          <PicturePicker label={t("groupPicture")} busy={setAvatar.isPending} onPick={(picture) => setAvatar.mutate({ id: conversation.id, picture }, { onError: fail })}>{avatar}</PicturePicker>
        ) : avatar}
        <h3 className="mt-4 text-xl font-semibold" dir="auto">{titleOf(conversation)}</h3>
        {peer && <p className="mt-0.5 text-sm text-ink-3 ltr-isolate">@{peer.username}</p>}
        {peer && (peer.online || peer.lastSeenAt) && <p className={cx("mt-1 text-sm", peer.online ? "font-medium text-lamp-text" : "text-ink-2")}>{peer.online ? t("online") : lastSeenText(peer.lastSeenAt!, lang)}</p>}
        {(peer?.bio || conversation.description) && <p className="mt-2 max-w-64 text-sm leading-relaxed text-ink-2" dir="auto">{peer?.bio || conversation.description}</p>}
      </div>

      <div className="mt-5 flex gap-2">
        <Button variant="soft" icon={muted ? Bell : BellOff} className="flex-1" onClick={() => setSettings({ id: conversation.id, settings: { muted: !muted } })}>{t(muted ? "unmute" : "mute")}</Button>
        {peer && conversation.canSend && <Button variant="soft" icon={Share2} className="flex-1" onClick={() => setSharing(true)}>{t("shareFriend")}</Button>}
        {isGroup && isAdmin && <Button variant="soft" icon={Pencil} className="flex-1" onClick={() => setEditing(true)}>{t("edit")}</Button>}
      </div>

      {isGroup && <Members conversation={conversation} />}
      <Media conversation={conversation} onClose={onClose} />

      <div className="mt-6 border-t border-line pt-3">
        <Button variant="quiet" icon={Image} className="w-full justify-start" onClick={() => setDecorating(true)}>{t("wallpaperHere")}</Button>
        {isGroup && <Button variant="quiet" icon={LogOut} className="w-full justify-start text-danger! hover:bg-danger-soft" onClick={() => setAsk("leave")}>{t("leaveGroup")}</Button>}
        {peer && (
          <>
            {conversation.canSend && <Button variant="quiet" icon={UserMinus} className="w-full justify-start" onClick={() => setAsk("unfriend")}>{t("removeFriend")}</Button>}
            {blocked ? (
              <Button variant="quiet" icon={Ban} className="w-full justify-start" onClick={() => block({ userId: peer.id, on: false }, { onError: fail })}>{t("unblock")}</Button>
            ) : (
              <Button variant="quiet" icon={Ban} className="w-full justify-start text-danger! hover:bg-danger-soft" onClick={() => setAsk("block")}>{t("block")}</Button>
            )}
          </>
        )}
      </div>

      <Dialog open={decorating} onClose={() => setDecorating(false)} title={t("wallpaperHere")}><WallpaperPicker conversationId={conversation.id} /></Dialog>
      <ShareFriendDialog person={sharing ? peer : null} onClose={() => setSharing(false)} />
      {isGroup && <EditGroupDialog group={conversation} open={editing} onClose={() => setEditing(false)} />}
      <Confirm open={ask === "leave"} onClose={() => setAsk(null)} title={t("leaveGroup")} body={t("leaveConfirm")} actions={[{ label: t("leaveGroup"), onSelect: () => leave(conversation.id, { onError: fail }) }]} />
      {peer && (
        <>
          <Confirm open={ask === "block"} onClose={() => setAsk(null)} title={t("blockTitle", { name: peer.fullName })} body={t("blockConfirm")} actions={[{ label: t("block"), onSelect: () => block({ userId: peer.id, on: true }, { onError: fail }) }]} />
          <Confirm open={ask === "unfriend"} onClose={() => setAsk(null)} title={t("removeFriend")} body={t("removeFriendConfirm")} actions={[{ label: t("removeFriend"), onSelect: () => unfriend(peer.id, { onError: fail }) }]} />
        </>
      )}
    </SidePanel>
  );
}

function Members({ conversation }: { conversation: Conversation }) {
  const t = useT();
  const { myId, isAdmin } = useChat();
  const [adding, setAdding] = useState(false);
  return (
    <section className="mt-6">
      <div className="mb-1 flex items-center justify-between">
        <h4 className="text-sm font-medium text-ink-2">{t("members", { n: conversation.members.length })}</h4>
        {isAdmin && <IconButton icon={UserPlus} label={t("addMembers")} onClick={() => setAdding(true)} />}
      </div>
      <ul>
        {conversation.members.map((member) => (
          <li key={member.user.id} className="flex items-center gap-3 py-1.5">
            <Avatar user={member.user} size="sm" />
            <span className="min-w-0 flex-1 text-[0.95rem]"><Cut>{member.user.id === myId ? t("you") : member.user.fullName}</Cut></span>
            {member.role === "admin" && <span className="text-xs text-ink-3">{t("admin")}</span>}
            {isAdmin && member.user.id !== myId && <MemberMenu groupId={conversation.id} member={member} />}
          </li>
        ))}
      </ul>
      <AddMembersDialog group={conversation} open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}

function MemberMenu({ groupId, member }: { groupId: string; member: Member }) {
  const t = useT();
  const { mutate: setRole } = useSetRole();
  const { mutate: remove } = useRemoveMember();
  const admin = member.role === "admin";
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger aria-label={`${t("more")}: ${member.user.fullName}`} className="grid size-9 place-items-center rounded-lg text-ink-3 hover:bg-brand-soft hover:text-ink">
        <EllipsisVertical className="size-4.5" aria-hidden />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" className={MENU}>
          <DropdownMenu.Item className={MENU_ITEM} onSelect={() => setRole({ id: groupId, userId: member.user.id, role: admin ? "member" : "admin" }, { onError: fail })}>{t(admin ? "removeAdmin" : "makeAdmin")}</DropdownMenu.Item>
          <DropdownMenu.Item className={cx(MENU_ITEM, "text-danger")} onSelect={() => remove({ id: groupId, userId: member.user.id }, { onError: fail })}>{t("removeFromGroup")}</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function Media({ conversation, onClose }: { conversation: Conversation; onClose: () => void }) {
  const t = useT();
  const lang = useLang();
  const { openPhoto, jumpTo } = useChat();
  const [kind, setKind] = useState<Attachment["kind"]>("image");
  const { data: messages, isPending } = useMedia(conversation.id, kind);
  const open = (messageId: string) => {
    jumpTo(messageId);
    if (coversChat()) onClose();
  };
  const items = (messages ?? []).flatMap((message) => message.attachments.filter((a) => a.kind === kind).map((attachment) => ({ message, attachment })));
  return (
    <section className="mt-6">
      <h4 className="mb-2 text-sm font-medium text-ink-2">{t("media")}</h4>
      <Choice hideLabel label={t("media")} value={kind} onChange={setKind} options={[{ value: "image", label: t("photos") }, { value: "voice", label: t("voices") }, { value: "file", label: t("files") }]} />
      {isPending ? <Spinner className="py-6" /> : !items.length ? <Empty title={t("noMedia")} /> : kind === "image" ? (
        <div className="mt-3 grid grid-cols-3 gap-1 overflow-hidden rounded-xl">
          {items.map(({ attachment }) => (
            <button key={attachment.id} type="button" onClick={() => openPhoto(attachment)} aria-label={t("openPhoto")} className="aspect-square bg-line">
              <img src={sourceOf(attachment)} alt={attachment.name} loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      ) : (
        <ul className="mt-2">
          {items.map(({ message, attachment }) => (
            <li key={attachment.id}>
              {kind === "file" ? (
                <a href={fileUrl(attachment.id, true)} download={attachment.name} className="flex items-center gap-3 rounded-xl px-1 py-2.5 hover:bg-brand-soft/60">
                  <FileText className="size-5 shrink-0 text-ink-3" aria-hidden />
                  <span className="min-w-0 flex-1 text-sm"><Cut>{attachment.name}</Cut></span>
                  <time dateTime={message.createdAt} className="text-xs text-ink-3">{listTime(message.createdAt, lang)}</time>
                </a>
              ) : (
                <button type="button" onClick={() => open(message.id)} className="flex w-full items-center gap-3 rounded-xl px-1 py-2.5 text-start hover:bg-brand-soft/60">
                  <Mic className="size-5 shrink-0 text-ink-3" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm"><bdi>{message.sender.fullName}</bdi> <span className="text-ink-3 ltr-isolate">{duration(attachment.duration ?? 0)}</span></span>
                  <time dateTime={message.createdAt} className="text-xs text-ink-3">{listTime(message.createdAt, lang)}</time>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
