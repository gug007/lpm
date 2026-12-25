import { clock } from "../../dictation/discard";
import { useDictationStore } from "../../store/dictation";

const BUTTON =
  "shrink-0 rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--dictation-muted)]";

// Asked in the recorder's own row before a long take is thrown away. The take
// goes on meanwhile. `length` is how long it was when it was asked. A short row
// has room for fewer words, down to the two buttons.
export function DictationDiscardAsk({ length }: { length: number }) {
  const { keep, cancel } = useDictationStore.getState();
  return (
    <div data-dictation-ask className="@container flex min-w-0 flex-1 items-center gap-1">
      <span
        role="alert"
        className="shrink-0 whitespace-nowrap pl-1.5 pr-1 text-[11.5px] font-medium text-[var(--dictation-ink)] @max-[16.5rem]:sr-only"
      >
        Discard {clock(length)}
        <span className="@max-[21rem]:sr-only"> of dictation</span>?
      </span>
      <button
        type="button"
        onClick={keep}
        className={`${BUTTON} bg-[var(--dictation-hover)] text-[var(--dictation-ink)]`}
      >
        Keep<span className="@max-[16.5rem]:sr-only"> recording</span>
      </button>
      <button
        type="button"
        onClick={cancel}
        title="Discard · Esc"
        className={`${BUTTON} text-[var(--accent-red)] hover:bg-[var(--dictation-hover)]`}
      >
        Discard
      </button>
    </div>
  );
}
