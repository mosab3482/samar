import { playPhrase, toWav } from "../lib/pluck";
import { usePrefs } from "../stores/prefs";

/** A few oud notes for a call that comes in, and one soft note at a time while a friend's side rings. */
const TONES = {
  incoming: () => playPhrase([[0, 0.5], [7, 0.5], [8, 0.5], [7, 1], [4, 0.5], [5, 0.5], [4, 0.5], [1, 0.5], [0, 1.5]], 0.34, 1.6),
  outgoing: () => playPhrase([[0, 0.5], [7, 1.5]], 0.5, 2.4),
};

let playing: HTMLAudioElement | null = null;

export function ring(tone: keyof typeof TONES | null) {
  if (playing) {
    playing.pause();
    URL.revokeObjectURL(playing.src);
    playing = null;
  }
  if (!tone || (tone === "incoming" && !usePrefs.getState().sound)) return;
  playing = new Audio(URL.createObjectURL(toWav(TONES[tone]())));
  playing.loop = true;
  playing.volume = tone === "incoming" ? 0.8 : 0.25;
  // Browsers refuse sound until the first click on the page. The call is still on the screen.
  playing.play().catch(() => {});
}
