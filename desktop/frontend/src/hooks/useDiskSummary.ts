import { MACHINE } from "../machineWords";
import { ago } from "../mobile/phoneStatus";
import { peerAlias, usePeerState } from "../peer/usePeerState";
import { relativeAgo } from "../relativeTime";
import { isCleaning, useDisk } from "../store/disk";

/** "This Mac · checked 2m ago", or while it checks again "This Mac · sizes from 12
 *  minutes ago · checking again, 3 of 23 places done". */
export function useDiskSummary(): string {
  const disk = useDisk();
  const { state } = usePeerState();
  const name = disk.machine ? peerAlias(state.peers, disk.machine) : MACHINE.ThisMachineTitle;
  const doing = () => {
    if (isCleaning(disk)) return "cleaning";
    if (disk.error) return "not checked";
    if (disk.checkedAt !== null) return `checked ${relativeAgo(disk.checkedAt / 1000)}`;
    if (disk.sizesFrom === null) return "checking";
    const done = disk.toCheck > 0 ? `, ${disk.toCheck - disk.waiting.length} of ${disk.toCheck} places done` : "";
    const from = ago(disk.sizesFrom, Date.now()).replace("just now", "a moment ago");
    return `sizes from ${from} · checking again${done}`;
  };
  return `${name} · ${doing()}`;
}
