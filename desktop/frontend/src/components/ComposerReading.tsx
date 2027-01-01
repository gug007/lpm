import { AudioLines, LocateFixed, X } from "lucide-react";
import { canHighlight } from "../conversation/findHighlights";
import { STOP_HINT, useReadAloudControls } from "../hooks/useReadAloudControls";
import { useTTSStore } from "../store/tts";
import { goToReading } from "../tts/goToReading";
import { showHeardWord } from "../tts/heardWord";
import { readingFrom } from "../tts/readingPlace";
import { sentenceAt } from "../tts/sentenceAt";
import { ReadingClock } from "./ReadingClock";
import { ReadingTransport } from "./ReadingTransport";
import { TTSSeekTrack } from "./TTSSeekTrack";
import { TTSSpeedMenu } from "./TTSSpeedMenu";
import { Tooltip } from "./ui/Tooltip";

const QUIET =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--composer-fg-muted)] transition-colors hover:bg-[color-mix(in_srgb,var(--composer-fg)_10%,transparent)] hover:text-[var(--composer-fg)] disabled:opacity-40";

// The player docked in a composer: the sentence being heard, the time, and the
// line under it is how far along it is. A reply from another tab says whose it is.
export function ComposerReading({ terminalId, projectName }: { terminalId: string; projectName: string }) {
  const { loading, playing, stop } = useReadAloudControls();
  const fromChat = useTTSStore((s) => s.source !== null);
  const from = useTTSStore((s) => readingFrom(s.origin, { terminalId, projectName }));
  const sentence = useTTSStore((s) => (s.at === null ? "" : sentenceAt(s.text, s.at)));
  const held = useTTSStore((s) => s.held);

  return (
    <div role="group" aria-label="Reading aloud" className="@container">
      <div className="flex h-9 items-center gap-1.5 pl-1.5 pr-1 text-[var(--composer-fg-muted)]">
        <ReadingTransport
          iconSize={13}
          playClassName="h-6 w-6 bg-[var(--composer-fg)] text-[var(--composer-surface)] transition-opacity hover:opacity-85"
          buttonClassName={QUIET}
        />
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
        <ReadingClock className={`text-[11px] ${from ? "hidden @sm:inline" : ""}`} />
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
