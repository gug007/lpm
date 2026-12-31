import { useEffect } from "react";
import { afterRun, freedBy, problemsText, type CleanRun } from "../diskRun";
import type { DiskSpace } from "../diskSpace";
import { formatDisk } from "../formatDisk";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { openMainView } from "../openMainView";
import { aliasFor } from "../peer/aliasFor";
import { useDisk } from "../store/disk";

async function tell(machine: string, run: CleanRun, disk: DiskSpace | null) {
  const where = machine ? await aliasFor(machine) : MACHINE.thisMachine;
  const stopped = run.plan.some((item) => !run.results[item.id]);
  const problems = problemsText(run);
  const description = [
    stopped ? "Your cleanup stopped early." : "Your cleanup is done.",
    problems,
    disk && `${formatDisk(disk.free)} is free on ${where} now.`,
  ];
  const isFine = !problems && freedBy(run) > 0;
  toast[isFine ? "success" : "warning"](afterRun(run, disk).title, {
    id: "disk-cleaned",
    description: description.filter(Boolean).join(" "),
    duration: Infinity,
    action: { label: "See what was cleaned", onClick: () => openMainView("disk") },
  });
}

/** Says how a cleanup went that nobody watched to its end. What was cleaned stays on
 *  the Disk space page until Done. */
export function useCleanupDoneNotice(): void {
  useEffect(
    () =>
      useDisk.subscribe(({ run, machine, disk, pages, watched }, before) => {
        if (!run && before.run) toast.dismiss("disk-cleaned");
        if (run?.over && before.run && !before.run.over && pages + watched === 0) void tell(machine, run, disk);
        if (run?.over && pages > before.pages) toast.dismiss("disk-cleaned");
      }),
    [],
  );
}
