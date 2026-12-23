import { Pause, Play } from "lucide-react";
import { useRef, useState } from "react";
import { useT } from "../../i18n";
import { sourceOf } from "../../lib/api";
import { duration } from "../../lib/time";
import type { Attachment } from "../../types";
import { cx } from "../../lib/cx";

const FLAT = Array.from({ length: 44 }, () => 30);
const SPEEDS = [1, 1.5, 2];

// Only one voice message plays at a time.
let playing: HTMLAudioElement | null = null;

export function VoicePlayer({ attachment, mine }: { attachment: Attachment; mine: boolean }) {
  const t = useT();
  const audio = useRef<HTMLAudioElement>(null);
  const [isPlaying, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const bars = attachment.waveform?.length ? attachment.waveform : FLAT;
  const total = attachment.duration || 1;
  const progress = Math.min(1, time / total);

  const toggle = () => {
    const element = audio.current;
    if (!element) return;
    if (!element.paused) return element.pause();
    if (playing !== element) playing?.pause();
    playing = element;
    element.playbackRate = speed;
    element.play().catch(() => setPlaying(false));
  };

  const seek = (seconds: number) => {
    if (!audio.current) return;
    audio.current.currentTime = seconds;
    setTime(seconds);
  };

  const nextSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(next);
    if (audio.current) audio.current.playbackRate = next;
  };

  return (
    <div className="flex w-72 max-w-full items-center gap-2.5 px-2.5 pt-2.5">
      <audio
        ref={audio}
        src={sourceOf(attachment)}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onEnded={() => setTime(0)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={t(isPlaying ? "pause" : "play")}
        className={cx("grid size-10 shrink-0 place-items-center rounded-full", mine ? "bg-mine-ink text-mine" : "bg-brand text-brand-ink")}
      >
        {isPlaying ? <Pause className="size-4.5 fill-current" aria-hidden /> : <Play className="ms-0.5 size-4.5 fill-current" aria-hidden />}
      </button>
      {/* Time runs from left to right in every language, as on any player. */}
      <div dir="ltr" className="relative min-w-0 flex-1">
        <div aria-hidden className="flex h-8 items-center gap-[2px]">
          {bars.map((level, i) => (
            <span
              key={i}
              className={cx("min-w-0 flex-1 rounded-full bg-current transition-opacity", i / bars.length < progress ? "opacity-100" : "opacity-35")}
              style={{ height: `${Math.max(10, level)}%` }}
            />
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={total}
          step={0.1}
          value={Math.min(time, total)}
          onChange={(event) => seek(Number(event.target.value))}
          aria-label={t("voiceMessage")}
          aria-valuetext={`${duration(time)} / ${duration(total)}`}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </div>
      <button type="button" onClick={nextSpeed} aria-label={t("speed")} className="ltr-isolate w-10 shrink-0 text-xs tabular-nums">
        {isPlaying || speed !== 1 ? `${speed}×` : duration(time || total)}
      </button>
    </div>
  );
}
