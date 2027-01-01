import { AudioLines, LoaderCircle, LocateFixed, Pause, Play, RotateCcw, SkipForward, X } from "lucide-react";
import { canHighlight } from "../conversation/findHighlights";
import { BACK_SECONDS, STOP_HINT, useReadAloudControls } from "../hooks/useReadAloudControls";
import { useDockReadAloud } from "../store/readAloudDock";
import { useTTSStore } from "../store/tts";
import { useVoiceOffer, useVoiceOfferPlace } from "../store/voiceOffer";
import { goToReading } from "../tts/goToReading";
import { showHeardWord } from "../tts/heardWord";
import { readingFrom } from "../tts/readingPlace";
import { sentenceAt } from "../tts/sentenceAt";
import { ReadAloudOffer } from "./ReadAloudOffer";
import { readingClock, TTSSeekTrack } from "./TTSSeekTrack";
import { TTSSpeedMenu } from "./TTSSpeedMenu";
import { Tooltip } from "./ui/Tooltip";

const QUIET =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--composer-fg-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--composer-fg)_10%,transparent)] hover:text-[var(--composer-fg)] disabled:opacity-40";

// A reading's player as the top row of the composer it's docked in, so it never
// covers the input: the sentence being heard, the time, and the line under it
// is how far along it is. Only the composer of the pane in front docks it, which
// may be another tab's than the reply's: it then says whose reply it is. With no
// voice installed to read with, it offers one.
export function ComposerReadAloudBar({
  docked,
  terminalId,
  projectName,
}: {
  docked: boolean;
  terminalId: string;
  projectName: string;
}) {
  const { status, loading, playing, duration, elapsed, toggleLabel, toggleHint, togglePause, seekBack, lastPart, skipPart, stop } =
    useReadAloudControls();
  const fromChat = useTTSStore((s) => s.source !== null);
  const from = useTTSStore((s) => readingFrom(s.origin, { terminalId, projectName }));
  const sentence = useTTSStore((s) => (s.at === null ? "" : sentenceAt(s.text, s.at)));
  const held = useTTSStore((s) => s.held);
  const reading = status !== "idle";
  const offered = useVoiceOffer((s) => s.pending !== null);
  useVoiceOfferPlace(docked);
  const shown = docked && (reading || offered);
  useDockReadAloud(shown);
  if (!shown) return null;
  if (!reading) return <ReadAloudOffer />;

  return (
    <div role="group" aria-label="Reading aloud" className="@container">
      <div className="flex h-9 items-center gap-1.5 pl-1.5 pr-1 text-[var(--composer-fg-muted)]">
        <Tooltip content={toggleHint}>
          <button
            type="button"
            aria-label={toggleLabel}
            onClick={togglePause}
            disabled={loading}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--composer-fg)] text-[var(--composer-surface)] transition-opacity hover:opacity-85 disabled:cursor-default disabled:hover:opacity-100"
          >
            {loading ? (
              <LoaderCircle size={12} strokeWidth={2.5} aria-hidden="true" className="animate-spin" />
            ) : playing ? (
              <Pause size={10} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={10} fill="currentColor" aria-hidden="true" className="translate-x-px" />
            )}
          </button>
        </Tooltip>
        <Tooltip content={`Back ${BACK_SECONDS} seconds`}>
          <button
            type="button"
            aria-label={`Back ${BACK_SECONDS} seconds`}
            onClick={seekBack}
            disabled={loading || duration === 0}
            className={QUIET}
          >
            <RotateCcw size={13} aria-hidden="true" />
          </button>
        </Tooltip>
        <Tooltip content="Next paragraph">
          <button
            type="button"
            aria-label="Next paragraph"
            onClick={skipPart}
            disabled={loading || lastPart}
            className={QUIET}
          >
            <SkipForward size={13} aria-hidden="true" />
          </button>
        </Tooltip>
        <AudioLines
          size={14}
          aria-hidden="true"
          className={`ml-0.5 shrink-0 ${playing ? "text-[var(--accent-blue)]" : ""}`}
        />
        <div className="flex min-w-0 flex-1 items-baseline gap-2 whitespace-nowrap text-[12px]">
          <span
            className={`shrink-0 ${from && playing ? "hidden @xs:inline" : ""} ${held ? "font-medium text-[var(--composer-fg)]" : ""}`}
          >
            {held ? "Paused while you dictate" : loading ? "Preparing voice…" : playing ? "Reading" : "Paused"}
          </span>
          {from && (
            <span title={from} className="min-w-0 shrink-[2] truncate font-medium text-[var(--composer-fg)] @lg:max-w-[45%] @lg:shrink-0">
              {from}
            </span>
          )}
          {sentence && !loading && (
            <span
              className={`hidden min-w-0 truncate @lg:block ${playing ? "text-[var(--composer-fg)]" : "text-[var(--composer-fg-secondary)]"}`}
            >
              {sentence}
            </span>
          )}
        </div>
        {duration > 0 && (
          <span className={`shrink-0 text-[11px] tabular-nums ${from ? "hidden @sm:inline" : ""}`}>
            {readingClock(elapsed)} / {readingClock(duration)}
          </span>
        )}
        <TTSSpeedMenu className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--composer-fg)_8%,transparent)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--composer-fg)] transition-colors hover:bg-[color-mix(in_srgb,var(--composer-fg)_14%,transparent)] data-[open=true]:bg-[var(--composer-fg)] data-[open=true]:text-[var(--composer-surface)]" />
        {(from || (fromChat && canHighlight())) && (
          <Tooltip
            content={from ? `Go to ${from}` : "Show in chat"}
            triggerClassName={from ? undefined : "hidden @md:inline-flex"}
          >
            <button type="button" aria-label="Show in chat" onClick={from ? goToReading : showHeardWord} className={QUIET}>
              <LocateFixed size={13} aria-hidden="true" />
            </button>
          </Tooltip>
        )}
        <Tooltip content={STOP_HINT}>
          <button type="button" aria-label="Stop reading" onClick={stop} className={QUIET}>
            <X size={13} aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
      <TTSSeekTrack
        className="h-0.5 bg-[var(--composer-border)] before:absolute before:inset-x-0 before:-inset-y-1 before:content-['']"
        fillClassName="bg-[var(--accent-blue)]"
        knobClassName="bg-[var(--composer-fg)]"
      />
    </div>
  );
}
