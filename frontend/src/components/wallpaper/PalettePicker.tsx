import { Check } from "lucide-react";
import { useId } from "react";
import { useT, type Key } from "../../i18n";
import { cx } from "../../lib/cx";
import { PALETTES, usePrefs, type Palette } from "../../stores/prefs";

const NAMES: Record<Palette, Key> = {
  samar: "pSamar", palm: "pPalm", sea: "pSea", pomegranate: "pPomegranate",
  lavender: "pLavender", coffee: "pCoffee", sunset: "pSunset", ink: "pInk",
};

/** The colours of the app. Each choice shows its day and its night. */
export function PalettePicker() {
  const t = useT();
  const name = useId();
  const { palette, set } = usePrefs();
  return (
    <fieldset>
      <legend className="mb-3 text-[0.95rem]">{t("palette")}</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {PALETTES.map((id) => (
          <label key={id} className="relative block text-sm text-ink-2 has-checked:font-medium has-checked:text-ink">
            <input type="radio" name={name} checked={palette === id} onChange={() => set({ palette: id })} className="peer sr-only" />
            <span className={cx("relative flex h-22 overflow-hidden rounded-2xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-lamp", palette === id ? "ring-3 ring-lamp" : "ring-1 ring-line")}>
              {(["light", "dark"] as const).map((time) => (
                <span key={time} data-palette={id} data-theme={time} className="flex flex-1 flex-col justify-end gap-1.5 bg-canvas p-2">
                  <span className="mb-auto h-1.5 w-1/2 rounded-full bg-ink-3/50" />
                  <span className="h-4 w-3/4 rounded-full rounded-es-sm bg-theirs" />
                  <span className="flex h-4 w-3/4 items-center justify-end self-end rounded-full rounded-ee-sm bg-mine pe-1.5"><span className="size-1.5 rounded-full bg-mine-accent" /></span>
                </span>
              ))}
            </span>
            <span className="mt-1.5 flex items-center justify-center gap-1.5">
              {palette === id && <Check className="size-4 text-lamp-text" aria-hidden />}
              {t(NAMES[id])}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
