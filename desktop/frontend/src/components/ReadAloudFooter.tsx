import { useRef, useState } from "react";
import { LoaderCircle, Pause, Play, X } from "lucide-react";
import { useTTSStore } from "../store/tts";
import { readingClock } from "./TTSSeekTrack";
import { ReadAloudPopover } from "./ReadAloudPopover";
import { ReadingBars } from "./ReadingBars";
import { TTSSpeedMenu } from "./TTSSpeedMenu";
import { Tooltip } from "./ui/Tooltip";

const QUIET =
  "flex h-5 w-5 shrink-0 items-center justify-center rounded text-[var(--composer-fg-muted)] transition-colors hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)]";

// A reading aloud while no composer shows it, in the footer where the tips go:
// whose reply it is, the time, and a line along the bottom for how far it has
// got. Its title opens the rest of the controls and the way back to the chat.
export function ReadAloudFooter({ projectName, rowHeight }: { projectName: string; rowHeight?: number }) {
  const status = useTTSStore((s) => s.status);
  const label = useTTSStore((s) => s.origin?.label ?? null);
  const progress = useTTSStore((s) => s.progress);
  const duration = useTTSStore((s) => s.duration);
  const togglePause = useTTSStore((s) => s.togglePause);
  const stop = useTTSStore((s) => s.stopReading);
  const chip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const loading = status === "loading";
  const playing = status === "playing";
  const toggleLabel = loading ? "Preparing voice" : playing ? "Pause" : "Play";
  const pct = Math.min(100, Math.max(0, progress));
  const elapsed = (pct / 100) * duration;

  return (
    <div className="flex min-w-0 flex-1 items-center" style={rowHeight ? { height: rowHeight } : undefined}>
      <div
        ref={chip}
        role="group"
        aria-label="Reading aloud"
        className="relative flex h-[26px] min-w-0 max-w-[380px] items-center gap-0.5 overflow-hidden rounded-md border border-[var(--composer-border)] bg-[var(--composer-surface)] px-[3px] text-[11px] text-[var(--composer-fg-secondary)]"
      >
        <Tooltip content={toggleLabel}>
          <button
            type="button"
            aria-label={toggleLabel}
            onClick={togglePause}
            disabled={loading}
            className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-[var(--composer-fg)] text-[var(--composer-surface)] transition-opacity hover:opacity-85 disabled:cursor-default disabled:hover:opacity-100"
          >
            {loading ? (
              <LoaderCircle size={11} strokeWidth={2.5} aria-hidden="true" className="animate-spin" />
            ) : playing ? (
              <Pause size={8} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={8} fill="currentColor" aria-hidden="true" className="translate-x-px" />
            )}
          </button>
        </Tooltip>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={open}
          title="Reading controls"
          className="flex h-5 min-w-0 items-center gap-1.5 rounded px-1.5 font-medium text-[var(--composer-fg)] transition-colors hover:bg-[var(--composer-hover-bg)]"
        >
          <ReadingBars
            playing={playing}
            className={playing ? "text-[var(--accent-blue)]" : "text-[var(--composer-fg-muted)]"}
          />
          <span className="truncate">{loading ? "Preparing voice…" : (label ?? "Reading aloud")}</span>
          {duration > 0 && (
            <span className="shrink-0 tabular-nums text-[var(--composer-fg-muted)]">
              {readingClock(elapsed)} / {readingClock(duration)}
            </span>
          )}
        </button>
        <TTSSpeedMenu className="shrink-0 rounded px-1 py-0.5 text-[11px] font-medium tabular-nums text-[var(--composer-fg-muted)] transition-colors hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] data-[open=true]:bg-[var(--composer-hover-bg)] data-[open=true]:text-[var(--composer-fg)]" />
        <Tooltip content="Stop reading">
          <button type="button" aria-label="Stop reading" onClick={stop} className={QUIET}>
            <X size={12} aria-hidden="true" />
          </button>
        </Tooltip>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 left-0 h-[2px] transition-[width] duration-150 ${
            playing ? "bg-[var(--accent-blue)]" : "bg-[var(--composer-fg-muted)]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {open && chip.current && (
        <ReadAloudPopover anchor={chip.current} projectName={projectName} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
