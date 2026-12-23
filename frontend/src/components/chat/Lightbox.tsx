import { Download, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useT } from "../../i18n";
import { fileUrl, sourceOf } from "../../lib/api";
import type { Attachment } from "../../types";

export function Lightbox({ photo, onClose }: { photo: Attachment | null; onClose: () => void }) {
  const t = useT();
  const action = "grid size-11 place-items-center rounded-full bg-white/12 text-white hover:bg-white/25";
  return (
    <Dialog.Root open={Boolean(photo)} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="animate-fade fixed inset-0 z-50 bg-[#060d18]/92" />
        <Dialog.Content aria-describedby={undefined} onClick={onClose} className="fixed inset-0 z-50 grid place-items-center p-4 outline-none">
          <Dialog.Title className="sr-only">{photo?.name || t("photo")}</Dialog.Title>
          {photo && <img src={sourceOf(photo)} alt={photo.name} onClick={(event) => event.stopPropagation()} className="max-h-[calc(100dvh-7rem)] max-w-full rounded-xl object-contain" />}
          <div className="absolute end-4 top-4 flex gap-2" onClick={(event) => event.stopPropagation()}>
            {photo && !photo.localUrl && (
              <a href={fileUrl(photo.id, true)} download={photo.name} aria-label={t("download")} title={t("download")} className={action}>
                <Download className="size-5" aria-hidden />
              </a>
            )}
            <Dialog.Close aria-label={t("close")} title={t("close")} className={action}>
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
