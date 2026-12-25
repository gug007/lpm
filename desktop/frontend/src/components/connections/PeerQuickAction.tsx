import type { RowAction } from "../../peer/rowAction";

const OUTLINE_PILL =
  "shrink-0 rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-active)] disabled:opacity-60";

const LABELS: Record<RowAction, string> = {
  resume: "Resume",
  pairAgain: "Pair again…",
  checkIdentity: "Check identity…",
  reconnect: "Reconnect",
  update: "Update",
};

// The button at the end of a machine's row, with Wake beside it for one that may
// only be asleep.
export function PeerQuickAction({
  action,
  name,
  onAct,
  onWake,
}: {
  action: RowAction;
  name: string;
  onAct: (action: RowAction) => void;
  onWake?: () => void;
}) {
  return (
    <span className="flex shrink-0 gap-1.5">
      {onWake && (
        <button type="button" onClick={onWake} title={`Wake ${name}`} className={OUTLINE_PILL}>
          Wake
        </button>
      )}
      <button type="button" onClick={() => onAct(action)} className={OUTLINE_PILL}>
        {LABELS[action]}
      </button>
    </span>
  );
}
