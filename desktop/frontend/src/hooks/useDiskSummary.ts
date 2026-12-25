import { MACHINE } from "../machineWords";
import { peerAlias, usePeerState } from "../peer/usePeerState";
import { relativeAgo } from "../relativeTime";
import { isCleaning, useDisk } from "../store/disk";

/** "This Mac · checked 2 minutes ago" */
export function useDiskSummary(): string {
  const disk = useDisk();
  const { state } = usePeerState();
  const name = disk.machine ? peerAlias(state.peers, disk.machine) : MACHINE.ThisMachineTitle;
  const doing = () => {
    if (isCleaning(disk)) return "cleaning";
    if (disk.error) return "not checked";
    return disk.checkedAt === null ? "checking" : `checked ${relativeAgo(disk.checkedAt / 1000)}`;
  };
  return `${name} · ${doing()}`;
}
