import { useEffect, useState } from "react";
import { cleaningSteps, groupRows } from "../../diskItems";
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
 *  for long, and cleaning it up. */
export function DiskBody() {
  const disk = useDisk();
  const [asking, setAsking] = useState(false);
  // Opened from the notice of an automatic cleanup: what it's about comes first,
  // as the rows a check finds would keep pushing it down.
  const [cameForLast] = useState(disk.lastOpen);
  const { open, leave, machine, run, items, picks } = disk;

  useEffect(() => {
    open();
    return leave;
  }, [open, leave]);

  const groups = groupRows(items, picks);
  const automatic = !isCleaning(disk) && !disk.error && <DiskAutomatic key={machine} machine={machine} />;
  const problems = run?.over ? run.plan.filter((item) => run.results[item.id]?.problem) : [];

  return (
    <div className="flex flex-col gap-7">
      <DiskHero groups={groups} onClean={() => setAsking(true)} />
      {cameForLast && automatic}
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
      {!cameForLast && automatic}
      <DiskConfirmDialog
        open={asking && groups.some((g) => g.state !== "none")}
        groups={groups}
        onCancel={() => setAsking(false)}
        onConfirm={(emptied) => {
          setAsking(false);
          void disk.clean(emptied);
        }}
      />
    </div>
  );
}
