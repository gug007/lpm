import { GitMerge } from "lucide-react";
import { lastSaverOf } from "../../memoryStage";
import { BTN_ON_NOTE, BTN_PRIMARY_TONE } from "../ui/buttons";

/** Says who saved the session while it was being edited, with the ways out in
 *  place of Save and Cancel. */
export function MemoryConflictBar({
  theirs,
  saving,
  comparing,
  onCompare,
  onDrop,
  onAdd,
}: {
  theirs: string;
  saving: boolean;
  comparing: boolean;
  onCompare: () => void;
  onDrop: () => void;
  onAdd: () => void;
}) {
  return (
    <div
      role="status"
      className="mx-4 mt-3 flex shrink-0 flex-wrap items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--accent-amber)_9%,var(--bg-primary))] py-[7px] pl-3 pr-2 text-[12px] text-[var(--text-primary)]"
    >
      <GitMerge size={14} aria-hidden className="shrink-0 text-[var(--accent-amber-text)]" />
      <p className="min-w-[14rem] flex-1">
        {lastSaverOf(theirs)} saved to this session while you were editing. Your text is still here.
      </p>
      <span className="flex shrink-0 flex-wrap items-center gap-2">
        <button type="button" onClick={onCompare} aria-pressed={comparing} className={BTN_ON_NOTE}>
          {comparing ? "Back to my text" : "See what changed"}
        </button>
        <button type="button" onClick={onDrop} disabled={saving} className={BTN_ON_NOTE}>
          Drop my edit
        </button>
        <button
          type="button"
          onClick={onAdd}
          disabled={saving}
          className={`rounded-md px-2.5 py-1 text-xs font-medium disabled:opacity-40 ${BTN_PRIMARY_TONE}`}
        >
          Add my text
        </button>
      </span>
    </div>
  );
}
