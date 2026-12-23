import { Pin, X } from "lucide-react";
import { useState } from "react";
import { useT } from "../../i18n";
import { previewText } from "../../lib/text";
import type { Message } from "../../types";
import { IconButton } from "../ui/controls";
import { useChat } from "./context";
import { Cut } from "../ui/Cut";

/** Shows one pinned message. Pressing it opens the message and moves on to the next one. */
export function PinnedBar({ pins, canUnpin }: { pins: Message[]; canUnpin: boolean }) {
  const t = useT();
  const { jumpTo, pin, myId } = useChat();
  const [index, setIndex] = useState(0);
  const current = pins[index % pins.length];
  return (
    <div className="flex items-center gap-1 border-b border-line bg-surface px-2 md:px-4">
      <button
        type="button"
        onClick={() => {
          jumpTo(current.id);
          setIndex((index + 1) % pins.length);
        }}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-2 text-start"
      >
        <Pin className="size-4.5 shrink-0 text-lamp-text" aria-hidden />
        <span className="min-w-0 text-[0.83rem]">
          <span className="block font-medium">
            {t("pinnedMessage")} {pins.length > 1 && <span className="font-normal text-ink-3 ltr-isolate">{(index % pins.length) + 1}/{pins.length}</span>}
          </span>
          <Cut className="text-ink-2">{previewText(current, myId, t)}</Cut>
        </span>
      </button>
      {canUnpin && <IconButton icon={X} label={t("unpin")} onClick={() => pin(current, false)} />}
    </div>
  );
}
