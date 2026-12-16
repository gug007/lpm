import { isLastOn, sharingStatus, type SharingComputer } from "../workSharing";
import { LaptopIcon } from "./connections/LaptopIcon";
import { Toggle } from "./ui/Toggle";

export function WorkSharingRow({
  computer,
  computers,
  onChange,
}: {
  computer: SharingComputer;
  computers: SharingComputer[];
  onChange: (on: boolean) => void;
}) {
  const { name, on, running } = computer;
  const last = isLastOn(computer, computers);
  return (
    <div className="flex items-center gap-2.5 px-3.5 py-[7px]">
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
        <div
          title={running.join("\n") || undefined}
          className={`truncate text-[11px] leading-[15px] ${
            running.length ? "text-[var(--accent-blue-text)]" : "text-[var(--text-muted)]"
          }`}
        >
          {sharingStatus(computer, computers)}
        </div>
      </div>
      <span title={last ? "At least one computer stays on" : undefined} className="flex shrink-0">
        <Toggle enabled={on} disabled={last} aria-label={`Use ${name} for this project`} onChange={onChange} />
      </span>
    </div>
  );
}
