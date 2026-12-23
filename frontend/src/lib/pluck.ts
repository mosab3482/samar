/** An oud string plucked in code (Karplus-Strong), so no sound file has to be loaded. */

export const RATE = 22_050;
/** The note D3, which the phrases are written from. */
export const D3 = 146.83;

export function pluck(out: Float32Array, at: number, frequency: number, seconds: number) {
  const string = Float32Array.from({ length: Math.round(RATE / frequency) }, () => Math.random() * 2 - 1);
  // Softens the attack: an oud is played with a flexible plectrum on gut-like strings.
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < string.length; i++) string[i] = (string[i] + string[i - 1]) / 2;
  const length = Math.min(out.length - at, Math.round(seconds * RATE));
  for (let i = 0; i < length; i++) {
    const n = i % string.length;
    out[at + i] += string[n];
    string[n] = (string[n] + string[(n + 1) % string.length]) * 0.4975;
  }
}

/** Plays [semitones from D3, length in beats] one after another, then stays silent for `rest` seconds. */
export function playPhrase(phrase: [number, number][], beat: number, rest: number): Float32Array {
  const seconds = phrase.reduce((sum, [, beats]) => sum + beats, 0) * beat + rest;
  const samples = new Float32Array(Math.round(seconds * RATE));
  let time = 0;
  for (const [step, beats] of phrase) {
    pluck(samples, Math.round(time * RATE), D3 * 2 ** (step / 12), beats * beat + 0.9);
    time += beats * beat;
  }
  const loudest = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  return samples.map((value) => (value / loudest) * 0.85);
}

export function toWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, "data"); view.setUint32(40, samples.length * 2, true);
  samples.forEach((value, i) => view.setInt16(44 + i * 2, value * 32_000, true));
  return new Blob([view], { type: "audio/wav" });
}
