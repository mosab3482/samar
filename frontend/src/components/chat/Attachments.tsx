import { FileText } from "lucide-react";
import { useLang, useT } from "../../i18n";
import { fileUrl, sourceOf } from "../../lib/api";
import { fileSize } from "../../lib/time";
import type { Attachment, Message } from "../../types";
import { cx } from "../../lib/cx";
import { useChat } from "./context";
import { VoicePlayer } from "./VoicePlayer";

export function Attachments({ message, mine }: { message: Message; mine: boolean }) {
  const photos = message.attachments.filter((a) => a.kind === "image");
  const others = message.attachments.filter((a) => a.kind !== "image");
  return (
    <>
      {photos.length > 0 && (
        <div className={cx("m-1.5 mb-0 grid gap-1 overflow-hidden rounded-xl", photos.length > 1 && "grid-cols-2")}>
          {photos.map((photo, i) => (
            <Photo key={photo.id} photo={photo} alone={photos.length === 1} wide={photos.length % 2 === 1 && photos.length > 1 && i === 0} />
          ))}
        </div>
      )}
      {others.map((attachment) =>
        attachment.kind === "voice" ? (
          <VoicePlayer key={attachment.id} attachment={attachment} mine={mine} />
        ) : (
          <FileCard key={attachment.id} attachment={attachment} mine={mine} pending={Boolean(message.delivery)} />
        ),
      )}
    </>
  );
}

const MAX_WIDTH = 340;
const MAX_HEIGHT = 380;

function Photo({ photo, alone, wide }: { photo: Attachment; alone: boolean; wide: boolean }) {
  const t = useT();
  const { openPhoto } = useChat();
  const { width = 4, height = 3 } = photo;
  // The space is reserved before the picture loads, so the conversation does not jump.
  const fitted = Math.max(140, Math.min(MAX_WIDTH, (MAX_HEIGHT * width) / height, Math.max(width, 220)));
  return (
    <button
      type="button"
      onClick={() => openPhoto(photo)}
      aria-label={t("openPhoto")}
      // A caption can make the bubble wider than the photo. The photo then grows with it, up to a point.
      style={alone ? { width: fitted, minWidth: "100%", maxHeight: MAX_HEIGHT * 1.1, aspectRatio: `${width} / ${height}` } : undefined}
      className={cx("block max-w-full overflow-hidden bg-line/50", !alone && "aspect-square w-full max-w-44", wide && "col-span-2 aspect-video! max-w-none")}
    >
      <img src={sourceOf(photo)} alt={photo.name} loading="lazy" className="size-full object-cover" />
    </button>
  );
}

function FileCard({ attachment, mine, pending }: { attachment: Attachment; mine: boolean; pending: boolean }) {
  const lang = useLang();
  return (
    <a
      href={pending ? undefined : fileUrl(attachment.id, true)}
      download={attachment.name}
      className={cx("m-1.5 mb-0 flex min-w-56 items-center gap-3 rounded-xl p-2.5", mine ? "bg-mine-well" : "bg-theirs-well")}
    >
      <FileText className="size-8 shrink-0" strokeWidth={1.5} aria-hidden />
      <span className="min-w-0">
        <span className="line-clamp-2 text-sm font-medium"><bdi>{attachment.name}</bdi></span>
        <span className="text-xs opacity-80">{fileSize(attachment.size, lang)}</span>
      </span>
    </a>
  );
}
