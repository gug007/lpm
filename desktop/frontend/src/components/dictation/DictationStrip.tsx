import { useDictationStore } from "../../store/dictation";
import { useDelayedFlag } from "../../hooks/useDelayedFlag";
import { XIcon } from "../icons";
import { Tooltip } from "../ui/Tooltip";
import { DICTATION_GHOST_BUTTON } from "./dictationButton";
import { DictationDiscardAsk } from "./DictationDiscardAsk";
import { DictationLoading } from "./DictationLoading";
import { DictationNotice } from "./DictationNotice";
import { DictationQuiet } from "./DictationQuiet";
import { DictationTimer } from "./DictationTimer";
import { DictationWaveform } from "./DictationWaveform";
import "./dictation.css";

// A warm model is ready in milliseconds; only a wait longer than this earns a
// "Loading" line instead of the (still silent) trace.
const PREPARING_REVEAL_MS = 300;

interface DictationStripProps {
  // The field shows a live model's words itself, so the trace stays here.
  wordsInField?: boolean;
}

// One row of the recorder: cancel, then whatever the take is doing — loading
// the model, the level trace, the live words, or what went wrong — and the
// clock. The composer shows it in place of its tools; other fields float it
// above themselves (DictationRecorder). Colors come from `--dictation-*`, set
// by the host (`.dictation-tone-*`).
export function DictationStrip({ wordsInField = false }: DictationStripProps) {
  const phase = useDictationStore((s) => s.phase);
  const startedAt = useDictationStore((s) => s.startedAt);
  const words = useDictationStore((s) => (s.live && !wordsInField ? s.partial : ""));
  const error = useDictationStore((s) => s.error);
  const silent = useDictationStore((s) => s.silent);
  const discardAsked = useDictationStore((s) => s.discardAsked);
  const { discard } = useDictationStore.getState();

  const waiting = phase === "connecting" || phase === "preparing";
  const showWait = useDelayedFlag(waiting, PREPARING_REVEAL_MS);
  const recording = phase === "recording";
  const transcribing = phase === "transcribing";

  if (phase === "error" && error) return <DictationNotice error={error} />;

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <span role="status" aria-live="polite" className="sr-only">
        {recording ? "Recording" : transcribing ? "Transcribing" : "Starting dictation"}
      </span>
      {discardAsked === null && (
        <Tooltip content="Cancel · Esc" delay={400}>
          <button type="button" onClick={discard} aria-label="Cancel dictation" className={DICTATION_GHOST_BUTTON}>
            <XIcon />
          </button>
        </Tooltip>
      )}

      {discardAsked !== null ? (
        <DictationDiscardAsk length={discardAsked} />
      ) : waiting && showWait ? (
        <DictationLoading />
      ) : silent ? (
        <DictationQuiet />
      ) : words ? (
        <div className="dictation-live flex min-w-0 flex-1 justify-end overflow-hidden whitespace-nowrap text-[12.5px] text-[var(--dictation-ink)]">
          <span className="shrink-0">{words}</span>
        </div>
      ) : (
        <DictationWaveform frozen={transcribing} />
      )}

      {!(waiting && showWait) && (
        <span className={discardAsked !== null ? "contents @max-[26rem]:hidden" : "contents"}>
          <DictationTimer startedAt={startedAt} running={recording} />
        </span>
      )}
    </div>
  );
}
