import { Square } from "lucide-react";
import { createPortal } from "react-dom";
import { useSecondsClock } from "../../hooks/useSecondsClock";
import { clock, RECORDING_LIMIT_MS } from "../../support/supportRecording";
import { RECORDING_CONTROLS } from "../../support/useSupportRecording";

// Over lpm while it records itself for a report: how long it's been, and Stop.
// It's in the video too, so nothing on it moves but the clock: the recording
// takes a frame only when the window changes.
export function SupportRecordingPill({ since, onStop }: { since: number | null; onStop: () => void }) {
  const now = useSecondsClock(since === null);

  return createPortal(
    <div
      {...{ [RECORDING_CONTROLS]: "" }}
      className="fixed bottom-6 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-3 rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] py-1.5 pl-4 pr-1.5 text-[13px] text-[var(--text-primary)] shadow-2xl"
    >
      <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-red)]" aria-hidden="true" />
      <span className="tabular-nums">
        {since === null
          ? "Starting the recording…"
          : `Recording lpm · ${clock(Math.max(0, now - since))} of ${clock(RECORDING_LIMIT_MS)}`}
      </span>
      <button
        type="button"
        disabled={since === null}
        onClick={onStop}
        className="flex items-center gap-1.5 rounded-full bg-[var(--accent-red)] px-3 py-1 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        <Square size={10} fill="currentColor" aria-hidden="true" />
        Stop
      </button>
    </div>,
    document.body,
  );
}
