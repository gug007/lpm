import { MicOff } from "lucide-react";
import { openVoicePlace } from "../../dictation/openVoicePlace";
import { DICTATION_BUTTON } from "./dictationButton";

// Said in the trace's place while the microphone gives nothing at all. The take
// goes on, and the first sound brings the trace back. A short row keeps the words.
// `head` is the red dot, off where the host already shows it's recording.
export function DictationQuiet({ head = true }: { head?: boolean }) {
  return (
    <div className="@container flex min-h-7 min-w-0 flex-1 items-center gap-2">
      <MicOff size={14} aria-hidden className="shrink-0 text-[var(--accent-amber)]" />
      <span role="alert" className="min-w-0 truncate text-[12px] text-[var(--dictation-ink)]">
        Can't hear you.<span className="@max-[23rem]:hidden"> Is the right microphone on?</span>
      </span>
      <span className="contents @max-[14rem]:hidden">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => openVoicePlace("sound")}
          className={DICTATION_BUTTON}
        >
          Sound settings
        </button>
      </span>
      {head && <span aria-hidden className="dictation-head ml-auto mr-1 h-2 w-2 shrink-0 rounded-full" />}
    </div>
  );
}
