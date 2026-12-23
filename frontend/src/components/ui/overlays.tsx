import { X } from "lucide-react";
import { AlertDialog, Dialog as RadixDialog } from "radix-ui";
import type { ReactNode } from "react";
import { useT } from "../../i18n";
import { cx } from "../../lib/cx";
import { Button } from "./controls";

const BACKDROP = "animate-fade fixed inset-0 z-40 bg-[#0b1524]/55";
const PANEL =
  "animate-pop fixed inset-x-3 top-1/2 z-50 mx-auto flex max-h-[min(44rem,calc(100dvh-1.5rem))] max-w-md -translate-y-1/2 flex-col rounded-3xl bg-surface shadow-pop outline-none";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Dialog({ open, onClose, title, children, footer }: DialogProps) {
  const t = useT();
  return (
    <RadixDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className={BACKDROP} />
        <RadixDialog.Content className={PANEL} aria-describedby={undefined}>
          <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
            <RadixDialog.Title className="text-lg font-semibold">{title}</RadixDialog.Title>
            <RadixDialog.Close
              aria-label={t("close")}
              className="-me-2 grid size-10 place-items-center rounded-xl text-ink-2 hover:bg-brand-soft"
            >
              <X className="size-5" aria-hidden />
            </RadixDialog.Close>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-1 pb-5">{children}</div>
          {footer && <footer className="flex gap-2 border-t border-line px-5 py-4">{footer}</footer>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

interface ConfirmProps {
  open: boolean;
  onClose: () => void;
  title: string;
  body: string;
  /** Tried in order. The safest choice, cancel, is always there and focused first. */
  actions: { label: string; onSelect: () => void; danger?: boolean }[];
}

export function Confirm({ open, onClose, title, body, actions }: ConfirmProps) {
  const t = useT();
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={BACKDROP} />
        <AlertDialog.Content className={cx(PANEL, "p-5")}>
          <AlertDialog.Title className="text-lg font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-1.5 text-sm leading-relaxed text-ink-2">{body}</AlertDialog.Description>
          <div className="mt-5 flex flex-col gap-2">
            {actions.map(({ label, onSelect, danger = true }) => (
              <AlertDialog.Action key={label} asChild onClick={onSelect}>
                <Button variant={danger ? "danger" : "soft"}>{label}</Button>
              </AlertDialog.Action>
            ))}
            <AlertDialog.Cancel asChild>
              <Button variant="quiet">{t("cancel")}</Button>
            </AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export const MENU =
  "animate-pop z-50 min-w-52 rounded-2xl border border-line bg-raised p-1.5 text-sm shadow-pop outline-none";
export const MENU_ITEM =
  "flex min-h-10 items-center gap-3 rounded-xl px-3 outline-none select-none data-[highlighted]:bg-brand-soft data-[disabled]:opacity-50";
