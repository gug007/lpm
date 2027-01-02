import type { WorkHistoryControls } from "../hooks/useWorkHistory";
import type { WorkSharingControls } from "../hooks/useWorkSharing";
import { saidOf, savedTime } from "../workHistory";
import { canTakeWork, HERE, sharingSummary, type ShownRun } from "../workSharing";
import { WorkSharingDone } from "./WorkSharingDone";
import { WorkSharingRow } from "./WorkSharingRow";
import { WorkSharingSaved } from "./WorkSharingSaved";
import { WorkSharingSpareRow } from "./WorkSharingSpareRow";
import { WorkSharingUnusableRow } from "./WorkSharingUnusableRow";
import { WorkSharingWaiting } from "./WorkSharingWaiting";

const SECTION = "mt-1.5 border-t border-[var(--border)]";

// The time saved, the computers a project's heavy work can go to, each with
// its switch and what it runs, the commands that wait and those that are done, then
// the computers that can't take any now.
export function WorkSharingMenu({
  controls,
  past,
  shown,
  onShow,
}: {
  controls: WorkSharingControls;
  past: WorkHistoryControls;
  // The command whose output is open.
  shown: number | null;
  onShow: (run: ShownRun) => void;
}) {
  const { work, readAt, setOn, setSparing, stop, use } = controls;
  const { computers, waiting, sparing } = work;
  const { periods, period, setPeriod, read } = past;
  const rest = computers.filter((c) => !canTakeWork(c));
  const here = computers.find((c) => c.id === HERE);
  const saved = read && savedTime(read.history, read.period, computers);
  const done = read?.history.done ?? [];
  return (
    <div
      role="dialog"
      aria-label="Computers for this project"
      className="flex max-h-[inherit] flex-col overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] pb-2 text-left shadow-xl"
    >
      <div className="px-3.5 pb-2 pt-3">
        <h2 className="text-[13px] font-semibold leading-[18px] text-[var(--text-primary)]">Run heavy work on</h2>
        {saved && (
          <p
            className={`mt-0.5 text-[12px] font-medium leading-[17px] ${
              saved.some ? "text-[var(--accent-green-text)]" : "text-[var(--text-muted)]"
            }`}
          >
            {saved.label}
          </p>
        )}
        <p className="mt-0.5 text-[12px] leading-[17px] text-[var(--text-secondary)]">{sharingSummary(work)}</p>
      </div>
      {saved && <WorkSharingSaved saved={saved} periods={periods} period={period} onPeriod={setPeriod} />}
      {computers.filter(canTakeWork).map((c) => (
        <WorkSharingRow
          key={c.id}
          computer={c}
          work={work}
          readAt={readAt}
          shown={shown}
          onShow={onShow}
          onChange={(on) => setOn(c.id, on)}
          onStop={stop}
        />
      ))}
      {waiting.length > 0 && (
        <div className={`${SECTION} pt-2.5`}>
          <WorkSharingWaiting waiting={waiting} onCancel={stop} />
        </div>
      )}
      {read && done.length > 0 && (
        <div className={`${SECTION} pt-2`}>
          <WorkSharingDone
            title={`Done ${saidOf(read.period, read.history)}`}
            done={done}
            count={read.history.commands}
            computers={computers}
            shown={shown}
            onShow={onShow}
          />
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
