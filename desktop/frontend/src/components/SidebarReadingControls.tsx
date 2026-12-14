import { X } from "lucide-react";
import { useTTSStore } from "../store/tts";
import { ReadingToggle } from "./ReadingToggle";
import { END_BUTTON_CLASS, stopPointer } from "./sidebarRowClass";

/** Pause and Stop for the reading aloud, on the sidebar row it came from. */
export function SidebarReadingControls({ className = "" }: { className?: string }) {
  const stop = useTTSStore((s) => s.stopReading);
  return (
    <span className={`flex items-center gap-px ${className}`}>
      <ReadingToggle className={END_BUTTON_CLASS} />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          stop();
        }}
        onPointerDown={stopPointer}
        className={END_BUTTON_CLASS}
        aria-label="Stop reading"
        title="Stop reading"
      >
        <X size={12} />
      </button>
    </span>
  );
}
