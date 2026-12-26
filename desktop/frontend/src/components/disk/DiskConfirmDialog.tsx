import { useState } from "react";
import { isSimulator } from "../../diskGroups";
import type { DiskGroupRow } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { listNames } from "../ignored/syncWords";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { DiskSimulatorChoice, type SimulatorChoice } from "./DiskSimulatorChoice";

const LEAD = "font-medium text-[var(--text-primary)]";
const EMPTIED = "the apps and sign-ins in the simulators.";

/** Asks before anything goes: what stays, what comes back and what doesn't. */
export function DiskConfirmDialog({
  open,
  groups,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  groups: readonly DiskGroupRow[];
  onCancel: () => void;
  // `emptied` keeps the simulators and only empties them.
  onConfirm: (emptied: boolean) => void;
}) {
  const [choice, setChoice] = useState<SimulatorChoice>("delete");
  const chosen = groups.filter((g) => g.state !== "none");
  const size = formatDisk(chosen.reduce((n, g) => n + g.chosen, 0));
  const back = chosen.filter((g) => !g.gone && !g.stops && !g.spare).map((g) => g.word);
  const spare = chosen.filter((g) => g.spare).map((g) => g.word);
  const hasSimulators = chosen.some((g) => isSimulator(g.id));
  const emptied = hasSimulators && choice === "reset";
  const gone = [...new Set(chosen.flatMap((g) => (emptied && isSimulator(g.id) ? EMPTIED : (g.gone ?? []))))];
  const stops = chosen.flatMap((g) => g.stops ?? []);
  // It asks anew each time.
  const over = (then: () => void) => () => {
    setChoice("delete");
    then();
  };
  return (
    <ConfirmDialog
      open={open}
      title={`Free up ${size}?`}
      confirmLabel={`Free ${size}`}
      widthClassName="w-[420px]"
      zIndexClassName="z-[75]"
      onCancel={over(onCancel)}
      onConfirm={over(() => onConfirm(emptied))}
      body={
        <div className="flex flex-col gap-2.5 text-pretty">
          <p>
            <span className={LEAD}>Stays:</span> your projects' code, changes, .env files, Git history and finished app builds.
          </p>
          {back.length > 0 && (
            <p>
              <span className={LEAD}>Comes back:</span> {listNames(back)}. Your next build, install or start takes longer.
            </p>
          )}
          {spare.length > 0 && (
            <p>
              <span className={LEAD}>Not needed any more:</span> {listNames(spare)}.
            </p>
          )}
          {stops.length > 0 && (
            <p>
              <span className={LEAD}>Stops working:</span> {stops.join(" Also ")}
            </p>
          )}
          {hasSimulators && <DiskSimulatorChoice value={choice} onChange={setChoice} />}
          {gone.length > 0 && (
            <p className="rounded-lg bg-[var(--accent-amber)]/12 px-3 py-2.5 text-[var(--accent-amber-text)]">
              <span className="font-medium">Can't be restored:</span> {gone.join(" Also ")}
            </p>
          )}
        </div>
      }
    />
  );
}
