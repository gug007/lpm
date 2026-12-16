import type { WorkCommand } from "../workSharing";
import { TEXT_ACTION } from "./ui/buttons";

const SHOWN = 2;

// The project's commands that wait for a free computer.
export function WorkSharingWaiting({
  waiting,
  onCancel,
}: {
  waiting: WorkCommand[];
  onCancel: (ids: number[]) => void;
}) {
  const more = waiting.slice(SHOWN);
  return (
    <div className="px-3.5 pb-1 text-[12px] leading-[19px]">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold text-[var(--text-muted)]">Waiting</h3>
        <button type="button" onClick={() => onCancel(waiting.map((c) => c.id))} className={`${TEXT_ACTION} -mr-1.5`}>
          {waiting.length > 1 ? "Cancel all" : "Cancel"}
        </button>
      </div>
      {waiting.slice(0, SHOWN).map((c) => (
        <div key={c.id} title={c.command} className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
          {c.command}
        </div>
      ))}
      {more.length > 0 && (
        <div title={more.map((c) => c.command).join("\n")} className="text-[11px] text-[var(--text-muted)]">
          and {more.length} more
        </div>
      )}
    </div>
  );
}
