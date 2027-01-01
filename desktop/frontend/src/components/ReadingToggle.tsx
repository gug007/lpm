import type { ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { useTTSStore } from "../store/tts";
import { stopPointer } from "./sidebarRowClass";

/** Pauses or resumes the reading aloud, showing `children`, or Pause or Play
 *  when there are none. It waits while the voice is prepared. */
export function ReadingToggle({ className, children }: { className: string; children?: ReactNode }) {
  const status = useTTSStore((s) => s.status);
  const togglePause = useTTSStore((s) => s.togglePause);
  const label = status === "loading" ? "Preparing voice" : status === "playing" ? "Pause reading" : "Resume reading";
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        togglePause();
      }}
      onPointerDown={stopPointer}
      aria-disabled={status === "loading" || undefined}
      className={className}
      aria-label={label}
      title={label}
    >
      {children ??
        (status === "paused" ? (
          <Play size={11} fill="currentColor" strokeWidth={0} className="translate-x-px" />
        ) : (
          <Pause size={11} fill="currentColor" strokeWidth={0} />
        ))}
    </button>
  );
}
