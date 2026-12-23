import { useCallback, useEffect, useRef, useState } from "react";
import { describeRecording } from "../../lib/media";
import type { OutgoingFile } from "../../queries/messages";

const MAX_SECONDS = 300;
const FORMATS = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

export const canRecord = () => typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices);

/** Records from the microphone. The microphone is released as soon as recording ends, however it ends. */
export function useRecorder() {
  const recorder = useRef<MediaRecorder | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);

  const release = useCallback(() => {
    recorder.current?.stream.getTracks().forEach((track) => track.stop());
    recorder.current = null;
    setStartedAt(null);
    setSeconds(0);
  }, []);

  useEffect(() => release, [release]);

  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => {
      const elapsed = (Date.now() - startedAt) / 1000;
      setSeconds(elapsed);
      if (elapsed >= MAX_SECONDS && recorder.current?.state === "recording") recorder.current.pause();
    }, 200);
    return () => clearInterval(timer);
  }, [startedAt]);

  /** Resolves false when the person did not allow the microphone. */
  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = FORMATS.find((format) => MediaRecorder.isTypeSupported(format));
      recorder.current = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
      recorder.current.start();
      setStartedAt(Date.now());
      return true;
    } catch {
      return false;
    }
  }, []);

  const finish = useCallback(async (): Promise<OutgoingFile | null> => {
    const current = recorder.current;
    if (!current) return null;
    const length = Math.min(seconds, MAX_SECONDS);
    const blob = await new Promise<Blob>((resolve) => {
      const chunks: Blob[] = [];
      current.ondataavailable = (event) => chunks.push(event.data);
      current.onstop = () => resolve(new Blob(chunks, { type: current.mimeType }));
      current.stop();
    });
    release();
    if (!blob.size) return null;
    const details = await describeRecording(blob);
    const extension = /mp4/.test(blob.type) ? "m4a" : /ogg/.test(blob.type) ? "ogg" : "webm";
    return {
      file: new File([blob], `voice.${extension}`, { type: blob.type }),
      kind: "voice",
      duration: Math.round((details?.duration ?? length) * 10) / 10,
      waveform: details?.waveform,
    };
  }, [seconds, release]);

  return { recording: startedAt !== null, seconds, start, finish, cancel: release };
}
