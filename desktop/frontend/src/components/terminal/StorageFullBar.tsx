import { formatDisk } from "../../formatDisk";
import type { DiskSpace } from "../../diskSpace";
import { MACHINE } from "../../machineWords";
import { peerAlias, usePeerState } from "../../peer/usePeerState";
import { isFull } from "../../storageFull";
import { LIMIT_PRIMARY } from "./limitButton";
import { TerminalNoticeBar } from "./TerminalNoticeBar";

interface StorageFullBarProps {
  // "" for this computer, else a paired one's slug.
  machine: string;
  disk: DiskSpace;
  // What a cleanup would free; null until it is known.
  couldGo: number | null;
  onFreeUp: () => void;
  onDismiss: () => void;
}

export function StorageFullBar({ machine, disk, couldGo, onFreeUp, onDismiss }: StorageFullBarProps) {
  const { state } = usePeerState();
  const where = machine ? peerAlias(state.peers, machine) : MACHINE.thisMachine;
  const full = isFull(disk);
  const cleanup = couldGo ? ` lpm can clean up about ${formatDisk(couldGo)} that comes back by itself.` : "";
  return (
    <TerminalNoticeBar
      testId="storage-full-bar"
      tone={full ? "var(--accent-red)" : "var(--accent-amber)"}
      headline={full ? "The disk is full" : "The disk is nearly full"}
      aside={`${formatDisk(disk.free)} free on ${where}`}
      detail={`A command here ran out of space.${cleanup}`}
      onDismiss={onDismiss}
    >
      <button type="button" onClick={onFreeUp} className={LIMIT_PRIMARY}>
        Free up space
      </button>
    </TerminalNoticeBar>
  );
}
