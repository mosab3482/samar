import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useT } from "../../i18n";
import { IconButton } from "../ui/controls";

/** Sits beside the chat on wide screens and covers it on small ones. */
export function SidePanel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && !document.querySelector("[role=dialog],[role=alertdialog],[role=menu]") && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <aside aria-label={title} className="flex w-88 shrink-0 flex-col border-s border-line bg-surface max-xl:absolute max-xl:inset-y-0 max-xl:end-0 max-xl:z-30 max-xl:shadow-pop max-md:w-full max-md:border-0">
      <header className="flex items-center justify-between gap-2 px-4 pt-3 pb-1">
        <h2 className="text-lg font-semibold">{title}</h2>
        <IconButton icon={X} label={t("close")} onClick={onClose} className="-me-1.5" />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">{children}</div>
    </aside>
  );
}
