import { idleStatus, isLastOn, type SharedWork, type SharingComputer, type ShownRun } from "../workSharing";
import { LaptopIcon } from "./connections/LaptopIcon";
import { StopIcon } from "./icons";
import { ICON_ACTION } from "./ui/buttons";
import { Toggle } from "./ui/Toggle";
import { WorkSharingRunning } from "./WorkSharingRunning";

const ALWAYS = "Agents in this project run commands there without asking. Switch it off to be asked again.";

export function WorkSharingRow({
  computer,
  work,
  readAt,
  shown,
  onShow,
  onChange,
  onStop,
}: {
  computer: SharingComputer;
  work: SharedWork;
  readAt: number;
  // The command whose output is open.
  shown: number | null;
  onShow: (run: ShownRun) => void;
  onChange: (on: boolean) => void;
  onStop: (ids: number[]) => void;
}) {
  const { id, name, on, running, always } = computer;
  const last = isLastOn(computer, work.computers);
  const stopLabel = running.length > 1 ? `Stop ${running.length} commands on ${name}` : `Stop it on ${name}`;
  return (
    <div
      className={`flex items-center gap-2.5 px-3.5 py-[7px] ${
        running.some((c) => c.id === shown) ? "bg-[var(--bg-hover)]" : ""
      }`}
    >
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors"
        style={{
          backgroundColor: on ? "color-mix(in srgb, var(--accent-green) 15%, transparent)" : "var(--bg-active)",
          color: on ? "var(--accent-green-text)" : "var(--text-muted)",
        }}
      >
        <LaptopIcon size={15} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium leading-[18px] text-[var(--text-primary)]">{name}</div>
        {running.length > 0 ? (
          <WorkSharingRunning running={running} readAt={readAt} shown={shown} onShow={(c) => onShow({ ...c, on: id })} />
        ) : (
          <div
            title={on && always ? ALWAYS : undefined}
            className="truncate text-[11px] leading-[15px] text-[var(--text-muted)]"
          >
            {idleStatus(computer, work)}
          </div>
        )}
      </div>
      {running.length > 0 && (
        <button
          type="button"
          title={stopLabel}
          aria-label={stopLabel}
          onClick={() => onStop(running.map((c) => c.id))}
          className={ICON_ACTION}
        >
          <StopIcon />
        </button>
      )}
      <span title={last ? "At least one computer stays on" : undefined} className="flex shrink-0">
        <Toggle enabled={on} disabled={last} aria-label={`Use ${name} for this project`} onChange={onChange} />
      </span>
    </div>
  );
}
