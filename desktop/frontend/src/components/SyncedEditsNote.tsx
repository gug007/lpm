import { Tooltip } from "./ui/Tooltip";

// Said up front on a copy that is syncing: the other machine's version wins.
export function SyncedEditsNote({ macName }: { macName: string }) {
  return (
    <Tooltip
      side="bottom"
      maxLines={3}
      triggerClassName="inline-flex shrink-0"
      content={`Updates from ${macName} replace what you change here. Pause keeps your edits.`}
    >
      <span className="whitespace-nowrap text-[var(--accent-amber-text)]">Edits here are replaced</span>
    </Tooltip>
  );
}
