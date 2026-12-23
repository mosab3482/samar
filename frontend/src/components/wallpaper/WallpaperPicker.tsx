import { Check, ImagePlus, Undo2 } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useT } from "../../i18n";
import { cx } from "../../lib/cx";
import { prepareFile } from "../../lib/media";
import { usePrefs } from "../../stores/prefs";
import { PATTERNS } from "./patterns";
import { SCENES } from "./scenes";
import { isPhoto, setWallpaper, useWallpaper } from "./store";
import { Wallpaper } from "./Wallpaper";

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2.5";

/** Chooses the background of all chats, or of one. Every choice shows itself. */
export function WallpaperPicker({ conversationId }: { conversationId?: string }) {
  const t = useT();
  const name = useId();
  const shared = usePrefs((state) => state.wallpaper);
  const own = usePrefs((state) => (conversationId ? state.chatWallpapers[conversationId] : undefined));
  const shown = useWallpaper(conversationId);
  const { soften, set } = usePrefs();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const value = conversationId ? (own ?? null) : shared;

  const choose = (id: string | null) => void setWallpaper(id, conversationId).catch(() => {});
  const choosePhoto = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    const prepared = await prepareFile(file);
    if (prepared.kind !== "image") toast.error(t("error.NOT_AN_IMAGE"));
    else await setWallpaper(prepared.file, conversationId).catch(() => toast.error(t("error.UNKNOWN")));
    setBusy(false);
  };

  const tile = (id: string | null, label: string, preview?: ReactNode) => (
    <Tile key={id ?? "same"} name={name} label={label} checked={value === id} onChoose={() => choose(id)}>
      {preview ?? <Wallpaper id={id!} scale={0.5} />}
    </Tile>
  );
  const isPicture = shown in SCENES || isPhoto(shown);

  return (
    <div className="space-y-5">
      <div className={GRID}>
        {conversationId && tile(null, t("wallpaperSame"), <><Wallpaper id={shared} scale={0.5} /><span className="absolute inset-x-0 top-2 mx-auto grid size-7 place-items-center rounded-full bg-raised text-ink-2"><Undo2 className="size-4 rtl:-scale-x-100" aria-hidden /></span></>)}
        {tile("plain", t("wPlain"))}
        {isPhoto(value ?? "") && tile(value, t("ownPhoto"))}
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="group text-center text-xs text-ink-2 disabled:opacity-60">
          <span className="grid aspect-3/4 place-items-center rounded-2xl border border-dashed border-ink-3/60 bg-canvas text-ink-3 group-hover:border-lamp group-hover:text-ink"><ImagePlus className="size-6" aria-hidden /></span>
          <span className="mt-1.5 block leading-snug">{t("choosePhoto")}</span>
        </button>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => { void choosePhoto(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
      <p className="text-xs leading-relaxed text-ink-3">{t("ownPhotoHint")}</p>
      <section aria-label={t("scenes")}>
        <h4 className="mb-2 text-sm font-medium text-ink-2">{t("scenes")}</h4>
        <div className={GRID}>{Object.entries(SCENES).map(([id, { name: label }]) => tile(id, t(label)))}</div>
      </section>
      {isPicture && (
        <label className="flex items-center gap-4 text-sm text-ink-2">
          <span className="shrink-0">{t("soften")}</span>
          <input type="range" min={0} max={80} step={10} value={soften} onChange={(event) => set({ soften: Number(event.target.value) })} className="slider h-8 min-w-0 flex-1 cursor-pointer" />
        </label>
      )}
      <section aria-label={t("patterns")}>
        <h4 className="mb-2 text-sm font-medium text-ink-2">{t("patterns")}</h4>
        <div className={GRID}>{Object.entries(PATTERNS).map(([id, { name: label }]) => tile(id, t(label)))}</div>
      </section>
    </div>
  );
}

/** A small chat window with the background behind two messages. */
function Tile({ name, label, checked, onChoose, children }: { name: string; label: string; checked: boolean; onChoose: () => void; children: ReactNode }) {
  return (
    <label className="relative block text-center text-xs text-ink-2 has-checked:font-medium has-checked:text-ink">
      <input type="radio" name={name} checked={checked} onChange={onChoose} className="peer sr-only" />
      <span className={cx("relative isolate block aspect-3/4 overflow-hidden rounded-2xl bg-canvas peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-lamp", !checked && "ring-1 ring-line")}>
        {children}
        <span className="absolute start-2 bottom-7 h-3.5 w-1/2 rounded-full rounded-es-sm bg-theirs" />
        <span className="absolute end-2 bottom-2 h-3.5 w-2/5 rounded-full rounded-ee-sm bg-mine" />
        {checked && <span className="absolute inset-0 rounded-2xl ring-3 ring-lamp ring-inset" />}
        {checked && <span className="absolute end-2 top-2 grid size-5.5 place-items-center rounded-full bg-lamp text-lamp-ink"><Check className="size-3.5" strokeWidth={3} aria-hidden /></span>}
      </span>
      <span className="mt-1.5 block leading-snug">{label}</span>
    </label>
  );
}
