import { useT, type Key } from "../../i18n";
import { EMOJI_SETS } from "../../lib/emoji";
import { usePrefs } from "../../stores/prefs";

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  const t = useT();
  const recent = usePrefs((state) => state.recentEmoji);
  const pick = (emoji: string) => {
    usePrefs.getState().set({ recentEmoji: [emoji, ...recent.filter((e) => e !== emoji)].slice(0, 16) });
    onPick(emoji);
  };
  const sets: [Key, string[]][] = recent.length ? [["emojiRecent", recent], ...EMOJI_SETS] : EMOJI_SETS;
  return (
    <div className="h-72 w-[19.5rem] max-w-[calc(100vw-1.5rem)] overflow-y-auto p-2">
      {sets.map(([title, emojis]) => (
        <section key={title} aria-label={t(title)}>
          <h3 className="px-1.5 pt-2 pb-1 text-xs font-medium text-ink-3">{t(title)}</h3>
          <div className="grid grid-cols-8">
            {emojis.map((emoji) => (
              <button key={emoji} type="button" onClick={() => pick(emoji)} aria-label={emoji} className="grid aspect-square place-items-center rounded-lg text-[1.35rem] leading-none hover:bg-brand-soft">
                {emoji}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
