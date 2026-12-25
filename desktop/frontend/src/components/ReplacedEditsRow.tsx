import { editsLabel, problemText } from "../replacedEditsText";
import type { ReplacedEntry } from "../store/replacedEdits";

/** One set of saved edits in the message about them: a way to have them back,
 *  and what stopped that. */
export function ReplacedEditsRow({
  entry,
  named,
  onPutBack,
}: {
  entry: ReplacedEntry;
  /** Others are listed too, so it says which these are. */
  named: boolean;
  onPutBack: (swap: boolean) => void;
}) {
  const { busy, problem } = entry;
  const blocked = problem?.kind === "inTheWay" && !problem.answer.ignored;
  const label = blocked ? "Save those and put mine back" : problem ? "Try again" : "Put mine back";

  return (
    <div className="flex flex-col gap-1">
      {named && (
        <div className="toast-description ml-[var(--toast-indent)] truncate">{editsLabel(entry)}</div>
      )}
      {problem && (
        <div role="alert" className="toast-description ml-[var(--toast-indent)] text-[var(--accent-red-text)]!">
          {problemText(problem)}
        </div>
      )}
      {problem?.kind !== "gone" && (
        <div className="toast-footer">
          <button
            type="button"
            className="toast-button toast-button-solid"
            aria-disabled={busy}
            aria-label={named ? `${label}: ${editsLabel(entry)}` : undefined}
            onClick={() => !busy && onPutBack(blocked)}
          >
            {busy ? "Putting them back…" : label}
          </button>
        </div>
      )}
    </div>
  );
}
