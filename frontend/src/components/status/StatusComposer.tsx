import { ImagePlus, Trash2, UsersRound } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { useT, type Key } from "../../i18n";
import { errorText } from "../../lib/api";
import { cx } from "../../lib/cx";
import { prepareFile } from "../../lib/media";
import { directionOf } from "../../lib/text";
import { useMe, useStatusAudience } from "../../queries/auth";
import { useFriends } from "../../queries/friends";
import type { OutgoingFile } from "../../queries/messages";
import { usePostStatus } from "../../queries/statuses";
import type { StatusStyle } from "../../types";
import { Avatar } from "../ui/Avatar";
import { Button, Empty, Field } from "../ui/controls";
import { Dialog } from "../ui/overlays";
import { PeoplePicker } from "../ui/PeoplePicker";
import { LOOKS, STYLES, letteringOf } from "./looks";

const MAX_BYTES = 10 * 1024 * 1024;
const STYLE_NAMES: Record<StatusStyle, Key> = { night: "pSamar", lamp: "wLanterns", dusk: "pSunset", palm: "pPalm", sea: "pSea", clay: "wDunes" };

/** Writes a status, or puts a photo in one. What you see is what friends will see. */
export default function StatusComposer({ onClose }: { onClose: () => void }) {
  const t = useT();
  const me = useMe();
  const [text, setText] = useState("");
  const [style, setStyle] = useState<StatusStyle>("night");
  const [photo, setPhoto] = useState<OutgoingFile | null>(null);
  const [hiding, setHiding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { mutate: post, isPending } = usePostStatus();
  const hidden = me.statusHiddenFrom.length;

  const choose = async (file?: File) => {
    if (!file) return;
    const prepared = await prepareFile(file);
    if (prepared.kind !== "image") toast.error(t("error.NOT_AN_IMAGE"));
    else if (prepared.file.size > MAX_BYTES) toast.error(t("error.FILE_TOO_LARGE"));
    else setPhoto(prepared);
  };
  const show = useCallback(
    (image: HTMLImageElement) => {
      if (!photo) return;
      const url = URL.createObjectURL(photo.file);
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [photo],
  );
  const submit = () =>
    post({ text: text.trim(), style, photo }, {
      onSuccess: () => {
        toast.success(t("statusPosted"));
        onClose();
      },
      onError: (error) => toast.error(errorText(error)),
    });

  if (hiding) return <Audience onClose={() => setHiding(false)} />;
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("addStatus")}
      footer={<Button className="flex-1" busy={isPending} disabled={!photo && !text.trim()} onClick={submit}>{t("statusPost")}</Button>}
    >
      {photo ? (
        <>
          <div className="relative grid h-80 place-items-center overflow-hidden rounded-2xl bg-[#0b1524]">
            <img ref={show} alt="" className="size-full object-contain" />
            <button type="button" onClick={() => setPhoto(null)} aria-label={t("removePicture")} title={t("removePicture")} className="absolute end-2 top-2 grid size-10 place-items-center rounded-full bg-black/55 text-white hover:bg-black/75">
              <Trash2 className="size-5" aria-hidden />
            </button>
          </div>
          <Field label={t("statusCaption")} value={text} onChange={(event) => setText(event.target.value)} maxLength={500} dir="auto" className="mt-3" />
        </>
      ) : (
        <>
          <label className="grid h-80 cursor-text place-items-center overflow-y-auto rounded-2xl p-6 transition-colors focus-within:ring-3 focus-within:ring-lamp" style={LOOKS[style]}>
            <textarea
              autoFocus
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={500}
              rows={1}
              dir={text ? directionOf(text) : undefined}
              placeholder={t("statusPlaceholder")}
              aria-label={t("statusPlaceholder")}
              className={cx("field-sizing-content w-full resize-none bg-transparent text-center text-balance outline-none placeholder:text-current placeholder:opacity-75", letteringOf(text || "."))}
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div role="radiogroup" aria-label={t("statusBackground")} className="flex gap-1 max-sm:w-full max-sm:justify-between">
              {STYLES.map((id) => (
                <button key={id} type="button" role="radio" aria-checked={style === id} aria-label={t(STYLE_NAMES[id])} title={t(STYLE_NAMES[id])} onClick={() => setStyle(id)} className="grid size-10 place-items-center rounded-full">
                  <span className={cx("size-7.5 rounded-full ring-offset-2 ring-offset-surface", style === id ? "ring-2 ring-lamp" : "ring-1 ring-line")} style={{ background: LOOKS[id].background }} />
                </button>
              ))}
            </div>
            <Button variant="soft" icon={ImagePlus} className="max-sm:w-full" onClick={() => input.current?.click()}>{t("statusAddPhoto")}</Button>
          </div>
        </>
      )}
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />
      <button type="button" onClick={() => setHiding(true)} className="mt-3 flex min-h-11 w-full items-center gap-2.5 rounded-xl text-start text-sm text-ink-2 hover:text-ink">
        <UsersRound className="size-4.5 shrink-0" aria-hidden />
        <span className="flex-1">{hidden ? t("statusHiddenCount", { n: hidden }) : t("statusForAll")}</span>
        <span className="font-medium text-lamp-text underline underline-offset-4">{t("edit")}</span>
      </button>
    </Dialog>
  );
}

function Audience({ onClose }: { onClose: () => void }) {
  const t = useT();
  const me = useMe();
  const { data } = useFriends();
  const friends = data?.friends ?? [];
  const [chosen, setChosen] = useState(me.statusHiddenFrom);
  const { mutate, isPending } = useStatusAudience();
  return (
    <Dialog open onClose={onClose} title={t("statusHide")} footer={<Button className="flex-1" busy={isPending} onClick={() => mutate(chosen, { onSuccess: onClose, onError: (error) => toast.error(errorText(error)) })}>{t("save")}</Button>}>
      {friends.length ? (
        <PeoplePicker label={t("chooseFriends")} chosen={chosen} onChange={setChosen} options={friends.map((friend) => ({ id: friend.id, title: friend.fullName, detail: `@${friend.username}`, avatar: <Avatar user={friend} size="sm" /> }))} />
      ) : (
        <Empty title={t("noFriendsTitle")} />
      )}
    </Dialog>
  );
}
