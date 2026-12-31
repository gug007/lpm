import { formatDisk } from "../../formatDisk";
import type { DiskSpace } from "../../diskSpace";
import { isFull } from "../../storageFull";
import { LIMIT_PRIMARY, LIMIT_QUIET } from "./limitButton";
import { TerminalNoticeBar } from "./TerminalNoticeBar";

interface StorageFullBarProps {
  // The computer, as its owner calls it.
  where: string;
  disk: DiskSpace;
  // What a cleanup would free; null until it is known.
  couldGo: number | null;
  // Cleans what comes back by itself; none while something else is being cleaned.
  onFree?: () => void;
  onChoose: () => void;
  onDismiss: () => void;
}

export function StorageFullBar({ where, disk, couldGo, onFree, onChoose, onDismiss }: StorageFullBarProps) {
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
      {couldGo && onFree ? (
        <>
          <button type="button" onClick={onChoose} className={LIMIT_QUIET}>
            Choose what…
          </button>
          <button type="button" onClick={onFree} className={LIMIT_PRIMARY}>
            Free {formatDisk(couldGo)}…
          </button>
        </>
      ) : (
        <button type="button" onClick={onChoose} className={LIMIT_PRIMARY}>
          Free up space
        </button>
      )}
    </TerminalNoticeBar>
  );
}
