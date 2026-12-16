import { isLinuxHost } from "../peer/platform";
import { canTakeWork, sharingFix, sharingStatus, sharingSummary, type SharingComputer } from "../workSharing";
import { MachineIcon } from "./MachineIcon";
import { WorkSharingRow } from "./WorkSharingRow";

// The computers a project's heavy work can go to, each with its switch, then
// the ones that can't take any now, with why.
export function WorkSharingMenu({
  computers,
  onChange,
}: {
  computers: SharingComputer[];
  onChange: (id: string, on: boolean) => void;
}) {
  const usable = computers.filter(canTakeWork);
  const rest = computers.filter((c) => !canTakeWork(c));
  return (
    <div
      role="dialog"
      aria-label="Computers for this project"
      className="flex max-h-[inherit] flex-col overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] pb-2 text-left shadow-xl"
    >
      <div className="px-3.5 pb-2 pt-3">
        <h2 className="text-[13px] font-semibold leading-[18px] text-[var(--text-primary)]">Run heavy work on</h2>
        <p className="mt-0.5 text-[12px] leading-[17px] text-[var(--text-secondary)]">{sharingSummary(computers)}</p>
      </div>
      {usable.map((c) => (
        <WorkSharingRow
          key={c.id}
          computer={c}
          computers={computers}
          onChange={(on) => onChange(c.id, on)}
        />
      ))}
      {rest.length > 0 && (
        <div className="mt-1.5 border-t border-[var(--border)] pt-2.5 text-[var(--text-muted)]">
          <h3 className="px-3.5 pb-1 text-[11px] font-semibold">Can't be used now</h3>
          {rest.map((c) => (
            <div key={c.id} title={sharingFix(c)} className="flex items-center gap-2.5 px-3.5 py-1.5">
              <MachineIcon server={isLinuxHost(c)} />
              <span className="min-w-0 truncate text-[13px] text-[var(--text-secondary)]">{c.name}</span>
              <span className="ml-auto shrink-0 pl-2 text-right text-[11px] leading-[15px]">
                {sharingStatus(c, computers)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
