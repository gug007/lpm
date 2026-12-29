import { describeOnceOn, type FirstRun } from "../../../jobsFirstRun";

// The footer of an automation that is off: when it would run, and the way to
// have saving turn it on.
export function JobOffNote({ run, onTurnOn }: { run: FirstRun | null; onTurnOn: () => void }) {
  return (
    <>
      <p className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
        <span className="h-[7px] w-[7px] shrink-0 rounded-full border-[1.5px] border-[var(--text-muted)]" />
        This automation is off
      </p>
      <p className="flex items-baseline gap-2.5 text-[12px] text-[var(--text-muted)]">
        {run && <span className="truncate">{describeOnceOn(run)}</span>}
        <button
          type="button"
          onClick={onTurnOn}
          title="Turns it on when you save"
          className="shrink-0 font-medium text-[var(--accent-cyan-text)] hover:underline"
        >
          Turn on
        </button>
      </p>
    </>
  );
}
