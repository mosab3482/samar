import { Eye, EyeOff, LoaderCircle, type LucideIcon } from "lucide-react";
import { Switch as RadixSwitch } from "radix-ui";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { useT } from "../../i18n";
import { cx } from "../../lib/cx";

const VARIANTS = {
  primary: "bg-brand text-brand-ink hover:bg-brand-strong",
  soft: "bg-brand-soft text-ink hover:bg-line",
  quiet: "text-ink-2 hover:bg-brand-soft hover:text-ink",
  danger: "bg-danger-soft text-danger hover:brightness-95 dark:hover:brightness-125",
};

interface ButtonProps extends ComponentProps<"button"> {
  variant?: keyof typeof VARIANTS;
  busy?: boolean;
  icon?: LucideIcon;
}

export function Button({ variant = "primary", busy, icon: Icon, className, children, disabled, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-busy={busy}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:opacity-60",
        VARIANTS[variant],
        className,
      )}
      {...props}
    >
      {busy ? <LoaderCircle className="size-4.5 animate-spin" aria-hidden /> : Icon && <Icon className="size-4.5" aria-hidden />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ComponentProps<"button"> {
  icon: LucideIcon;
  label: string;
  /** Mirrors arrows and other directional icons in right-to-left layouts. */
  directional?: boolean;
  active?: boolean;
}

export function IconButton({ icon: Icon, label, directional, active, className, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "grid size-10 shrink-0 place-items-center rounded-xl transition-colors disabled:opacity-50",
        active ? "bg-brand-soft text-ink" : "text-ink-2 hover:bg-brand-soft hover:text-ink",
        className,
      )}
      {...props}
    >
      <Icon className={cx("size-5", directional && "rtl:-scale-x-100")} aria-hidden />
    </button>
  );
}

interface FieldProps extends ComponentProps<"input"> {
  label: string;
  hint?: string;
  error?: string;
}

const INPUT =
  "w-full rounded-xl border bg-raised px-3.5 text-[0.95rem] text-ink placeholder:text-ink-3 outline-none focus:border-lamp focus:ring-2 focus:ring-lamp/40";

export function Field({ label, hint, error, type = "text", className, ...props }: FieldProps) {
  const id = useId();
  const t = useT();
  const [shown, setShown] = useState(false);
  const isPassword = type === "password";
  const note = error ?? hint;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-2">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          placeholder=" "
          type={isPassword && shown ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={note ? `${id}-note` : undefined}
          className={cx(INPUT, "h-12", isPassword && "pe-12", error ? "border-danger" : "border-line")}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={t(shown ? "hidePassword" : "showPassword")}
            className="absolute inset-y-0 end-0 grid w-12 place-items-center rounded-xl text-ink-3 hover:text-ink"
          >
            {shown ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
          </button>
        )}
      </div>
      {note && (
        <p id={`${id}-note`} className={cx("mt-1.5 text-xs leading-relaxed", error ? "text-danger" : "text-ink-3")}>
          {note}
        </p>
      )}
    </div>
  );
}

export function TextArea({ label, className, ...props }: ComponentProps<"textarea"> & { label: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink-2">
        {label}
      </label>
      <textarea id={id} rows={2} className={cx(INPUT, "resize-none border-line py-3 leading-relaxed")} {...props} />
    </div>
  );
}

interface ToggleProps {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}

export function Toggle({ label, hint, checked, onChange, disabled }: ToggleProps) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0">
        <span className="block text-[0.95rem]">{label}</span>
        {hint && <span className="mt-0.5 block text-xs leading-relaxed text-ink-3">{hint}</span>}
      </label>
      <RadixSwitch.Root
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        className="flex h-7 w-12 shrink-0 items-center rounded-full bg-line p-1 transition-colors disabled:opacity-60 data-[state=checked]:bg-lamp"
      >
        <RadixSwitch.Thumb className="size-5 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-5 rtl:data-[state=checked]:-translate-x-5" />
      </RadixSwitch.Root>
    </div>
  );
}

interface ChoiceProps<V extends string> {
  label: string;
  value: V;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
  hideLabel?: boolean;
}

/** A small set of options, all visible at once. */
export function Choice<V extends string>({ label, value, options, onChange, hideLabel }: ChoiceProps<V>) {
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "mb-2 text-[0.95rem]"}>{label}</legend>
      <div className="flex gap-1 rounded-xl bg-canvas p-1">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-9 flex-1 items-center justify-center rounded-lg px-3 text-center text-sm text-ink-2 transition-colors has-checked:bg-raised has-checked:font-medium has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-lamp"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const Spinner = ({ className }: { className?: string }) => {
  const t = useT();
  return (
    <div role="status" className={cx("grid place-items-center text-ink-3", className)}>
      <LoaderCircle className="size-7 animate-spin" aria-hidden />
      <span className="sr-only">{t("loading")}</span>
    </div>
  );
};

export function Empty({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-xs flex-col items-center px-6 py-10 text-center">
      <p className="font-medium text-balance">{title}</p>
      {body && <p className="mt-1.5 text-sm leading-relaxed text-ink-3 text-balance">{body}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}
