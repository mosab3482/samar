import type { OutgoingFile } from "../queries/messages";

const loadImage = async (file: Blob) => {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
};

const toBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

function draw(bitmap: ImageBitmap, width: number, height: number, crop = { x: 0, y: 0, w: bitmap.width, h: bitmap.height }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h, 0, 0, width, height);
  return canvas;
}

const PHOTO_EDGE = 2048;

/**
 * Photos are drawn again before they are sent. That makes them smaller and leaves out
 * what cameras hide inside the file, such as where the photo was taken.
 */
export async function prepareFile(file: File): Promise<OutgoingFile> {
  const isPhoto = /^image\/(jpeg|png|webp|gif)$/.test(file.type);
  const bitmap = isPhoto ? await loadImage(file) : null;
  if (!bitmap) return { file, kind: "file" };
  const scale = Math.min(1, PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  // Drawing a GIF would keep only its first frame.
  if (file.type === "image/gif") return { file, kind: "image", width, height };
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  const blob = await toBlob(draw(bitmap, width, height), type, 0.86);
  bitmap.close();
  if (!blob) return { file, kind: "file" };
  const extension = blob.type === "image/jpeg" ? "jpg" : blob.type.replace("image/", "");
  const name = `${file.name.replace(/\.[^.]*$/, "")}.${extension}`;
  return { file: new File([blob], name, { type: blob.type }), kind: "image", width, height };
}

/** A square picture, cut from the middle. */
export async function prepareAvatar(file: File): Promise<Blob | null> {
  const bitmap = await loadImage(file);
  if (!bitmap) return null;
  const side = Math.min(bitmap.width, bitmap.height);
  const crop = { x: (bitmap.width - side) / 2, y: (bitmap.height - side) / 2, w: side, h: side };
  const blob = await toBlob(draw(bitmap, 320, 320, crop), "image/webp", 0.88);
  bitmap.close();
  return blob;
}

const BARS = 44;

/** Loudness over time, as whole numbers from 0 to 100, plus the exact length. */
export async function describeRecording(blob: Blob): Promise<{ waveform: number[]; duration: number } | null> {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    const samples = audio.getChannelData(0);
    const size = Math.max(1, Math.floor(samples.length / BARS));
    const levels = Array.from({ length: BARS }, (_, bar) => {
      let sum = 0;
      for (let i = bar * size; i < (bar + 1) * size; i += 8) sum += (samples[i] ?? 0) ** 2;
      return Math.sqrt(sum / (size / 8));
    });
    const loudest = Math.max(...levels, 0.01);
    return { waveform: levels.map((level) => Math.round((level / loudest) * 100)), duration: audio.duration };
  } catch {
    return null;
  } finally {
    void context.close();
  }
}

/** Opens the share sheet of the device. Resolves false where there is none, so the caller can copy instead. */
export async function shareLink(title: string, url: string): Promise<boolean> {
  if (!navigator.share) return false;
  try {
    await navigator.share({ title, url });
  } catch (error) {
    // Closing the sheet is a choice, not a failure.
    return error instanceof DOMException && error.name === "AbortError";
  }
  return true;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
