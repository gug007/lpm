import { useMemo } from "react";
import { CornerDownLeft, LoaderCircle, Pause, Play, RotateCcw, Square } from "lucide-react";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import { useTTSStore } from "../store/tts";
import { goToReading } from "../tts/goToReading";
import { heardSentence } from "../tts/sentenceAt";
import { readingClock, TTSSeekTrack } from "./TTSSeekTrack";
import { ReadingBars } from "./ReadingBars";
import { ContextMenuShell } from "./ui/ContextMenuShell";

const BACK_SECONDS = 5;
const QUIET =
  "flex shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40";

// The footer player's full controls: whose reply it is and the way back to it,
// the sentence being heard with its word marked, where the reading is and the
// buttons to move it.
export function ReadAloudPopover({
  anchor,
  projectName,
  onClose,
}: {
  anchor: HTMLElement;
  /** The project whose footer opened it; a reply from another one says where it's from. */
  projectName: string;
  onClose: () => void;
}) {
  const status = useTTSStore((s) => s.status);
  const origin = useTTSStore((s) => s.origin);
  const text = useTTSStore((s) => s.text);
  const at = useTTSStore((s) => s.at);
  const heard = useMemo(() => (at === null ? null : heardSentence(text, at)), [text, at]);
  const progress = useTTSStore((s) => s.progress);
  const duration = useTTSStore((s) => s.duration);
  const togglePause = useTTSStore((s) => s.togglePause);
  const seekBack = useTTSStore((s) => s.seekBack);
  const stop = useTTSStore((s) => s.stopReading);
  const loading = status === "loading";
  const playing = status === "playing";
  const toggleLabel = loading ? "Preparing voice" : playing ? "Pause" : "Play";
  const elapsed = (Math.min(100, Math.max(0, progress)) / 100) * duration;
  const elsewhere = origin && origin.projectName !== projectName ? projectLabel(origin.projectName) : null;

  return (
    <ContextMenuShell anchor={anchor} side="top" minWidth={340} onClose={onClose}>
      <div role="dialog" aria-label="Reading aloud" className="flex w-[360px] max-w-[calc(100vw-32px)] flex-col gap-3 px-3 py-2">
        <div className="flex items-center gap-2.5">
          <ReadingBars playing={playing} className={playing ? "text-[var(--accent-blue)]" : "text-[var(--text-muted)]"} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
              {origin?.label ?? "Reading aloud"}
            </div>
            {elsewhere && <div className="truncate text-[11px] text-[var(--text-muted)]">{elsewhere}</div>}
          </div>
          {origin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                goToReading();
              }}
              className="flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
            >
              <CornerDownLeft size={13} aria-hidden="true" />
              Back to chat
            </button>
          )}
        </div>
        {heard && (
          <p className="m-0 line-clamp-3 text-[13px] leading-5 text-[var(--text-secondary)]">
            {heard.before}
            <mark className="rounded-[3px] bg-[color-mix(in_srgb,var(--accent-blue)_28%,transparent)] px-0.5 text-[var(--text-primary)]">
              {heard.word}
            </mark>
            {heard.after}
          </p>
        )}
        <div>
          <TTSSeekTrack
            className="h-1 rounded-full bg-[var(--border)] before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-['']"
            fillClassName="rounded-full bg-[var(--accent-blue)]"
            knobClassName="bg-[var(--text-primary)]"
          />
          <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-[var(--text-muted)]">
            <span>{readingClock(elapsed)}</span>
            <span>{duration > 0 ? readingClock(duration) : "–:––"}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={`Back ${BACK_SECONDS} seconds`}
            title={`Back ${BACK_SECONDS} seconds`}
            onClick={() => seekBack(BACK_SECONDS)}
            disabled={loading || duration === 0}
            className={`${QUIET} h-8 w-8 rounded-full`}
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={togglePause}
            disabled={loading}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:cursor-default disabled:hover:opacity-100"
          >
            {loading ? (
              <LoaderCircle size={15} strokeWidth={2.5} aria-hidden="true" className="animate-spin" />
            ) : playing ? (
              <Pause size={13} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={13} fill="currentColor" aria-hidden="true" className="translate-x-px" />
            )}
          </button>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => {
              onClose();
              stop();
            }}
            className={`${QUIET} h-7 gap-1.5 px-2.5 text-[12px]`}
          >
            <Square size={11} fill="currentColor" aria-hidden="true" />
            Stop
          </button>
        </div>
      </div>
    </ContextMenuShell>
  );
}

function projectLabel(projectName: string): string {
  return projectName === GLOBAL_TERMINALS_KEY ? "Terminals" : projectName;
}
