import type { WorkSharingControls } from "../hooks/useWorkSharing";
import { canTakeWork, HERE, sharingSummary } from "../workSharing";
import { WorkSharingRow } from "./WorkSharingRow";
import { WorkSharingSpareRow } from "./WorkSharingSpareRow";
import { WorkSharingUnusableRow } from "./WorkSharingUnusableRow";
import { WorkSharingWaiting } from "./WorkSharingWaiting";

const SECTION = "mt-1.5 border-t border-[var(--border)]";

// The computers a project's heavy work can go to, each with its switch and what
// it runs, the commands that wait, then the computers that can't take any now.
export function WorkSharingMenu({ controls }: { controls: WorkSharingControls }) {
  const { work, readAt, setOn, setSparing, stop, use } = controls;
  const { computers, waiting, sparing } = work;
  const rest = computers.filter((c) => !canTakeWork(c));
  const here = computers.find((c) => c.id === HERE);
  return (
    <div
      role="dialog"
      aria-label="Computers for this project"
      className="flex max-h-[inherit] flex-col overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] pb-2 text-left shadow-xl"
    >
      <div className="px-3.5 pb-2 pt-3">
        <h2 className="text-[13px] font-semibold leading-[18px] text-[var(--text-primary)]">Run heavy work on</h2>
        <p className="mt-0.5 text-[12px] leading-[17px] text-[var(--text-secondary)]">{sharingSummary(work)}</p>
      </div>
      {computers.filter(canTakeWork).map((c) => (
        <WorkSharingRow
          key={c.id}
          computer={c}
          work={work}
          readAt={readAt}
          onChange={(on) => setOn(c.id, on)}
          onStop={stop}
        />
      ))}
      {waiting.length > 0 && (
        <div className={`${SECTION} pt-2.5`}>
          <WorkSharingWaiting waiting={waiting} onCancel={stop} />
        </div>
      )}
      {rest.length > 0 && (
        <div className={`${SECTION} pt-2.5`}>
          <h3 className="px-3.5 pb-1 text-[11px] font-semibold text-[var(--text-muted)]">Can't be used now</h3>
          {rest.map((c) => (
            <WorkSharingUnusableRow key={c.id} computer={c} onUse={() => use(c.id)} />
          ))}
        </div>
      )}
      {sparing && here && (
        <div className={`${SECTION} pt-1.5`}>
          <WorkSharingSpareRow name={here.name} on={sparing.on} onChange={setSparing} />
        </div>
      )}
    </div>
  );
}
