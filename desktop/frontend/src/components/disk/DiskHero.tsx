import type { ReactNode } from "react";
import { bytesOf, undecidedBytes, type DiskGroupRow } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import type { DiskSpace } from "../../diskSpace";
import { hasPicks } from "../../diskPicks";
import { afterRun, freedBy, type CleanRun } from "../../diskRun";
import { useDisk } from "../../store/disk";
import { BTN_PRIMARY_TONE } from "../ui/buttons";
import { CARD_CLASS } from "../ui/fields";
import { DiskBar, type DiskBarPart } from "./DiskBar";
import { DiskOutlook } from "./DiskOutlook";

const ACTION =
  "h-10 shrink-0 rounded-lg px-5 text-[14px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] disabled:opacity-40";
const PRIMARY = `${ACTION} ${BTN_PRIMARY_TONE}`;
const QUIET = `${ACTION} border border-[var(--border)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]`;

const RESET = `${ACTION} px-3! text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`;

const GONE = "bg-[var(--accent-cyan)]";
const OPEN = "bg-[color-mix(in_srgb,var(--accent-cyan)_38%,var(--bg-active))]";
const USED = "bg-[var(--text-muted)]";
const FREE = "bg-[var(--bg-active)]";

interface Said {
  title: string;
  text: ReactNode;
  warn?: string;
  action?: ReactNode;
}

/** How much can go, with the button that starts it, and how it went. */
export function DiskHero({ groups, onClean }: { groups: readonly DiskGroupRow[]; onClean: () => void }) {
  const { disk, run, error, checkedAt, sizesFrom, waiting, toCheck, picks, memory, stop, finish, reset } = useDisk();
  const chosen = groups.reduce((n, g) => n + g.chosen, 0);
  const forGood = groups.reduce((n, g) => n + (g.gone ? g.chosen : 0), 0);

  const said = (): Said => {
    if (run && !run.over) {
      return {
        title: "Freeing up space…",
        text: `${formatDisk(freedBy(run))} of ${formatDisk(bytesOf(run.plan))}. You can keep working.`,
        action: (
          <button type="button" className={QUIET} onClick={stop} disabled={run.stopping}>
            {run.stopping ? "Stopping…" : "Stop"}
          </button>
        ),
      };
    }
    if (run) return { ...afterRun(run, disk), action: done(finish) };
    if (error) return { title: "Couldn't check", text: error };
    // While it checks again the last list stays, and cleaning waits for the new one.
    const isAgain = sizesFrom !== null && groups.length > 0;
    if (checkedAt === null && !isAgain) {
      return {
        title: chosen > 0 ? `${formatDisk(chosen)} found so far` : "Checking…",
        text: toCheck > 0 ? `${toCheck - waiting.length} of ${toCheck} places checked.` : "Looking for what can go.",
      };
    }
    const undo = (hasPicks(picks) || memory === "unread") && (
      <button type="button" className={RESET} onClick={reset}>
        Reset to default
      </button>
    );
    const clean = (
      <div className="flex flex-wrap items-center gap-2">
        {undo}
        <button type="button" className={chosen > 0 ? PRIMARY : QUIET} onClick={onClean} disabled={chosen === 0 || isAgain}>
          Clean up…
        </button>
      </div>
    );
    if (chosen > 0) {
      return {
        title: `Free up ${formatDisk(chosen)}`,
        text: "Your projects' code and changes stay.",
        warn: forGood > 0 ? `${formatDisk(forGood)} of it can't be restored.` : undefined,
        action: clean,
      };
    }
    if (groups.some((g) => !g.gone)) {
      return { title: "Nothing selected", text: "Tick what you want to clean.", action: clean };
    }
    return {
      title: "All clean",
      text: `${disk ? `${formatDisk(disk.free)} is free. ` : ""}There will be more to clean after you build and test again.`,
      action: groups.length > 0 ? clean : undo,
    };
  };

  const { title, text, warn, action } = said();
  return (
    <section className={`flex flex-col gap-5 p-6 ${CARD_CLASS}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-1" aria-live="polite">
          <h2 className="text-[26px] font-semibold leading-tight tracking-tight tabular-nums text-[var(--text-primary)]">
            {title}
          </h2>
          <p className="text-pretty text-[13px] tabular-nums text-[var(--text-secondary)]">{text}</p>
          {memory === "unread" && !run && (
            <p className="text-[13px] text-[var(--accent-amber-text)]">
              What you ticked before can't be read any more. Reset to default to start over.
            </p>
          )}
          {warn && <p className="text-[13px] text-[var(--accent-amber-text)]">{warn}</p>}
        </div>
        {action}
      </div>
      <DiskBar parts={bar(run, disk, chosen, undecidedBytes(groups))} />
      {!run && !error && <DiskOutlook />}
    </section>
  );
}

const done = (finish: () => void) => (
  <button type="button" className={QUIET} onClick={finish}>
    Done
  </button>
);

function bar(run: CleanRun | null, disk: DiskSpace | null, chosen: number, undecided: number): DiskBarPart[] {
  if (run && !run.over) {
    const freed = freedBy(run);
    return [
      { name: "Freed so far", bytes: freed, color: GONE },
      { name: "Left to clean", bytes: Math.max(0, bytesOf(run.plan) - freed), color: FREE },
    ];
  }
  if (!disk) return [];
  const used = Math.max(0, disk.total - disk.free);
  const freeNow = { name: "Free now", bytes: disk.free, color: FREE };
  if (run) return [{ name: "Used", bytes: used, color: USED }, freeNow];
  return [
    { name: "Stays", bytes: Math.max(0, used - chosen - undecided), color: USED },
    ...(undecided > 0 ? [{ name: "You decide", bytes: undecided, color: OPEN }] : []),
    { name: "Selected", bytes: chosen, color: GONE },
    freeNow,
  ];
}
