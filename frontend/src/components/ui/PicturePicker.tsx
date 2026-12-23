import { Camera } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { useT } from "../../i18n";
import { prepareAvatar } from "../../lib/media";

/** An avatar that opens the file picker and hands back a small square picture. */
export function PicturePicker({ label, busy, onPick, children }: { label: string; busy?: boolean; onPick: (picture: Blob) => void; children: ReactNode }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const choose = async (file?: File) => {
    if (!file) return;
    const picture = await prepareAvatar(file);
    if (picture) onPick(picture);
    else toast.error(t("error.NOT_AN_IMAGE"));
  };
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} aria-label={label} title={label} className="relative rounded-full disabled:opacity-60">
        {children}
        <span aria-hidden className="absolute -end-1 -bottom-1 grid size-9 place-items-center rounded-full border-[3px] border-surface bg-brand text-brand-ink">
          <Camera className="size-4" />
        </span>
      </button>
    </>
  );
}
