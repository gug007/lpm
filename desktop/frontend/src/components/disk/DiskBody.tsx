import { useEffect, useRef, useState } from "react";
import { agreeAlways, newlyAutomatic } from "../../diskAlways";
import { cleaningPlan, cleaningSteps, groupRows, onlyRow } from "../../diskItems";
import { useAutoCleanup } from "../../hooks/useAutoCleanup";
import { useDiskHistory } from "../../hooks/useDiskHistory";
import { isCleaning, useDisk } from "../../store/disk";
import { DiskAddFolder } from "./DiskAddFolder";
import { DiskAutomatic } from "./DiskAutomatic";
import { DiskConfirmDialog } from "./DiskConfirmDialog";
import { DiskGroups } from "./DiskGroups";
import { DiskHero } from "./DiskHero";
import { DiskLeftAlone } from "./DiskLeftAlone";
import { DiskOthers } from "./DiskOthers";
import { DiskProblems } from "./DiskProblems";
import { DiskSteps } from "./DiskSteps";

/** What takes space on a computer and comes back by itself, or hasn't been used
 *  for long, and cleaning it up. `onPast` hears whether the top card is scrolled
 *  out of view. */
export function DiskBody({ onPast }: { onPast: (past: boolean) => void }) {
  const disk = useDisk();
  const top = useRef<HTMLDivElement>(null);
  // Opened for the automatic cleanup: what it's about comes first, as the rows a
  // check finds would keep pushing it down.
  const [cameForAutomatic] = useState(disk.lastOpen || disk.automaticFirst);
  const { open, leave, machine, run, items, picks, order, memory, asking, ask } = disk;
  const auto = useAutoCleanup(machine);
  const past = useDiskHistory(machine);

  useEffect(() => {
    open();
    return leave;
  }, [open, leave]);

  useEffect(() => {
    const seen = new IntersectionObserver(([card]) => onPast(!card!.isIntersecting));
    seen.observe(top.current!);
    return () => seen.disconnect();
  }, [onPast]);

  const groups = groupRows(items, picks, order);
  const automatic = !isCleaning(disk) && !disk.error && <DiskAutomatic key={machine} machine={machine} auto={auto} />;
  const asked = asking === null || asking === "ticked" ? groups : onlyRow(asking, picks);
  const automaticToo =
    asking === "ticked" && memory === "kept" ? newlyAutomatic(machine, { items, picks, settings: auto.settings, past }, asked) : [];
  const problems = run?.over ? run.plan.filter((item) => run.results[item.id]?.problem) : [];

  return (
    <div className="flex flex-col gap-7">
      <div ref={top}>
        <DiskHero groups={groups} onClean={() => ask("ticked")} />
      </div>
      {cameForAutomatic && automatic}
      {run ? (
        <>
          <DiskSteps title={run.over ? "What was cleaned" : "Cleaning now"} steps={cleaningSteps(run.plan, run.results, run.over)} />
          {problems.length > 0 && <DiskProblems items={problems} results={run.results} />}
        </>
      ) : (
        <>
          <DiskGroups
            title="Safe to clean"
            text="All of it comes back by itself when you need it."
            groups={groups.filter((g) => g.safe)}
          />
          <DiskGroups title="You decide" text="lpm ticks none of these until you do." groups={groups.filter((g) => !g.safe)}>
            {!disk.error && <DiskAddFolder machine={machine} />}
          </DiskGroups>
          {!disk.error && (
            <div className="flex flex-col gap-3">
              <DiskLeftAlone key={`left/${machine}`} machine={machine} />
              <DiskOthers key={machine} machine={machine} />
            </div>
          )}
        </>
      )}
      {!cameForAutomatic && automatic}
      <DiskConfirmDialog
        open={asking !== null && !run && asked.some((g) => g.state !== "none")}
        groups={asked}
        automatic={automaticToo}
        onCancel={() => ask(null)}
        onConfirm={(emptied, always) => {
          ask(null);
          const kinds = automaticToo.map((g) => g.id);
          if (always) agreeAlways(machine, kinds);
          if (asking === "ticked") void disk.clean(emptied, always ? [] : kinds);
          else void disk.cleanThese(machine, cleaningPlan(asked), emptied);
        }}
      />
    </div>
  );
}
