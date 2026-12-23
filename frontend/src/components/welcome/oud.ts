import { playPhrase, RATE, toWav } from "../../lib/pluck";
import type { Attachment } from "../../types";

// Hijaz on D: [semitones from D3, length in beats]
const PHRASE: [number, number][] = [
  [0, 1], [7, 0.5], [8, 0.5], [7, 0.5], [5, 0.5], [4, 1], [1, 0.5], [4, 0.5], [5, 0.5], [4, 0.5],
  [1, 0.5], [0, 1.5], [-5, 0.5], [0, 0.5], [1, 0.5], [4, 0.5], [1, 0.5], [0, 2.5],
];

let made: Attachment | null = null;

/** A short oud phrase, as the voice message of the introduction page. */
export function oudRecording(): Attachment {
  if (made) return made;
  const samples = playPhrase(PHRASE, 0.42, 0.6);
  const part = Math.floor(samples.length / 44);
  const levels = Array.from({ length: 44 }, (_, i) => Math.hypot(...samples.subarray(i * part, i * part + part).filter((_, n) => n % 8 === 0)));
  const peak = Math.max(...levels);
  const blob = toWav(samples);
  made = {
    id: "oud", kind: "voice", name: "oud.wav", mime: "audio/wav", size: blob.size, duration: samples.length / RATE,
    waveform: levels.map((level) => Math.round((level / peak) * 100)), localUrl: URL.createObjectURL(blob),
  };
  return made;
}
