import { useState } from "react";
import { goneList } from "../../diskGone";
import { isSimulator, type DiskGroup } from "../../diskGroups";
import { cleaningPlan, type DiskGroupRow } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { listNames } from "../ignored/syncWords";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { DiskFromNowOn } from "./DiskFromNowOn";
import { DiskGoneBox } from "./DiskGoneBox";
import { DiskSimulatorChoice, type SimulatorChoice } from "./DiskSimulatorChoice";

const LEAD = "font-medium text-[var(--text-primary)]";
const NONE: readonly DiskGroup[] = [];

/** Asks before anything goes: what stays, what comes back and what doesn't. */
export function DiskConfirmDialog({
  open,
  groups,
  automatic = NONE,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  groups: readonly DiskGroupRow[];
  // What would also go automatically from now on, unless they say otherwise.
  automatic?: readonly DiskGroup[];
  onCancel: () => void;
  // `emptied` keeps the simulators and only empties them. `always` is a yes to
  // `automatic`.
  onConfirm: (emptied: boolean, always: boolean) => void;
}) {
  const [choice, setChoice] = useState<SimulatorChoice>("delete");
  const [always, setAlways] = useState(false);
  const chosen = groups.filter((g) => cleaningPlan([g]).length > 0);
  const size = formatDisk(chosen.reduce((n, g) => n + g.chosen, 0));
  const back = chosen.filter((g) => !g.gone && !g.stops && !g.spare).map((g) => g.word);
  const spare = chosen.filter((g) => g.spare).map((g) => g.word);
  const hasSimulators = chosen.some((g) => isSimulator(g.id));
  const emptied = hasSimulators && choice === "reset";
  const gone = goneList(chosen, emptied);
  const stops = chosen.flatMap((g) => g.stops ?? []);
  // It asks anew each time.
  const over = (then: () => void) => () => {
    setChoice("delete");
    setAlways(false);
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
      onConfirm={over(() => onConfirm(emptied, always))}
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
          {gone.rows.length > 0 && <DiskGoneBox gone={gone} />}
          {automatic.length > 0 && <DiskFromNowOn kinds={automatic} value={always} onChange={setAlways} />}
        </div>
      }
    />
  );
}
