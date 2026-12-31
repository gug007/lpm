import { ExternalLink } from "lucide-react";
import { openVoicePlace } from "../../dictation/openVoicePlace";
import { MICROPHONE_DENIED, useDictationStore, type DictationError } from "../../store/dictation";
import { AlertCircleIcon, XIcon } from "../icons";
import { DICTATION_BUTTON, DICTATION_GHOST_BUTTON } from "./dictationButton";

const RETRYABLE = new Set(["no_speech", "too_short"]);
const DENIED = "VoiceToText isn't allowed to use the microphone yet.";

// What went wrong with a take, and the one thing to do about it.
export function DictationNotice({ error }: { error: DictationError }) {
  const { retry, cancel } = useDictationStore.getState();
  const denied = error.code === MICROPHONE_DENIED;
  const message = denied ? DENIED : error.message;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <span role="status" aria-live="polite" className="sr-only">
        {message}
        {error.kept && " Your recording is kept in VoiceToText."}
      </span>
      <span className="ml-1.5 shrink-0 text-[var(--accent-red)] [&>svg]:h-3.5 [&>svg]:w-3.5">
        <AlertCircleIcon />
      </span>
      <p title={error.message} className="min-w-0 flex-1 text-[11.5px] leading-[14px] text-[var(--dictation-ink)]">
        <span className={error.kept ? "line-clamp-1" : "line-clamp-2"}>{message}</span>
        {error.kept && (
          <span className="line-clamp-1 text-[var(--dictation-muted)]">Your recording is kept in VoiceToText.</span>
        )}
      </p>
      {denied && (
        <button type="button" onClick={() => openVoicePlace("microphone")} className={DICTATION_BUTTON}>
          Open setting
          <ExternalLink size={11} aria-hidden />
        </button>
      )}
      {error.kept && (
        <button type="button" onClick={() => openVoicePlace("app")} className={DICTATION_BUTTON}>
          Open VoiceToText
        </button>
      )}
      {RETRYABLE.has(error.code) && (
        <button
          type="button"
          onClick={retry}
          className="shrink-0 rounded-lg px-2 py-1 text-[11.5px] font-medium text-[var(--dictation-ink)] transition-colors hover:bg-[var(--dictation-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dictation-muted)]"
        >
          Record again
        </button>
      )}
      <button type="button" onClick={cancel} aria-label="Dismiss" className={DICTATION_GHOST_BUTTON}>
        <XIcon />
      </button>
    </div>
  );
}
