import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useT } from "../../i18n";
import { cx } from "../../lib/cx";
import { Cut } from "./Cut";

export interface Option {
  id: string;
  title: string;
  detail?: string;
  avatar: ReactNode;
}

interface Props {
  label: string;
  options: Option[];
  chosen: string[];
  onChange: (ids: string[]) => void;
  max?: number;
}

/** A searchable list where several rows can be ticked. */
export function PeoplePicker({ label, options, chosen, onChange, max = Infinity }: Props) {
  const t = useT();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = options.filter((o) => `${o.title} ${o.detail ?? ""}`.toLowerCase().includes(q));
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium text-ink-2">{label}</legend>
      {options.length > 6 && (
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className="mb-2 h-11 w-full rounded-xl bg-canvas px-3.5 text-sm outline-none focus:ring-2 focus:ring-lamp/60"
        />
      )}
      <div className="-mx-2">
        {shown.map((option) => {
          const on = chosen.includes(option.id);
          return (
            <label key={option.id} className="relative flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-brand-soft/60 has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-lamp">
              {option.avatar}
              <span className="min-w-0 flex-1">
                <Cut className="text-[0.95rem]">{option.title}</Cut>
                {option.detail && <span className="block truncate text-xs text-ink-3">{option.detail}</span>}
              </span>
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                disabled={!on && chosen.length >= max}
                onChange={() => onChange(on ? chosen.filter((id) => id !== option.id) : [...chosen, option.id])}
              />
              <span aria-hidden className={cx("grid size-6 place-items-center rounded-full border-2", on ? "border-lamp bg-lamp text-lamp-ink" : "border-line")}>
                {on && <Check className="size-4" strokeWidth={3} />}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
