import { memo } from "react";
import { usePrefs } from "../../stores/prefs";
import { PATTERNS, maskOf, type PatternId } from "./patterns";
import { SCENES, type SceneId } from "./scenes";
import { isPhoto, usePhotoUrl } from "./store";

const MASKS = Object.fromEntries(Object.entries(PATTERNS).map(([id, pattern]) => [id, maskOf(pattern)]));

interface Props {
  id: string;
  /** Smaller tiles, for a small preview. */
  scale?: number;
}

/** Fills its parent with a chat background. The parent keeps its own colour underneath. */
export const Wallpaper = memo(function Wallpaper({ id, scale = 1 }: Props) {
  if (id in PATTERNS) {
    const { width, height, strength } = PATTERNS[id as PatternId];
    const size = `${width * scale}px ${height * scale}px`;
    return <div aria-hidden className="absolute inset-0 -z-10 bg-ink" style={{ opacity: strength, maskImage: MASKS[id], maskSize: size, WebkitMaskImage: MASKS[id], WebkitMaskSize: size }} />;
  }
  if (id in SCENES) {
    const { Picture } = SCENES[id as SceneId];
    return <Softened><Picture /></Softened>;
  }
  return isPhoto(id) ? <Softened><Photo id={id} /></Softened> : null;
});

function Softened({ children }: { children: React.ReactNode }) {
  const soften = usePrefs((state) => state.soften);
  return (
    <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
      {children}
      <div className="absolute inset-0 bg-canvas" style={{ opacity: soften / 100 }} />
    </div>
  );
}

function Photo({ id }: { id: string }) {
  const url = usePhotoUrl(id);
  return url && <img src={url} alt="" className="animate-fade absolute inset-0 size-full object-cover" />;
}
