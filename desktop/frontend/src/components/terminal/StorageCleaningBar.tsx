import { bytesOf } from "../../diskItems";
import { afterRun, freedBy, problemsText, type CleanRun } from "../../diskRun";
import type { DiskSpace } from "../../diskSpace";
import { formatDisk } from "../../formatDisk";
import { LIMIT_BUTTON } from "./limitButton";
import { TerminalNoticeBar } from "./TerminalNoticeBar";

interface StorageCleaningBarProps {
  where: string;
  run: CleanRun;
  disk: DiskSpace | null;
  onStop: () => void;
  onSee: () => void;
  onDismiss: () => void;
}

/** How a cleanup of the computer this terminal runs on goes, and how it went. */
export function StorageCleaningBar({ where, run, disk, onStop, onSee, onDismiss }: StorageCleaningBarProps) {
  const freed = freedBy(run);
  if (!run.over) {
    return (
      <TerminalNoticeBar
        testId="storage-cleaning-bar"
        tone="var(--accent-cyan)"
        headline="Freeing up space…"
        aside={<span className="tabular-nums">{`${formatDisk(freed)} of ${formatDisk(bytesOf(run.plan))} freed`}</span>}
        detail="You can keep working."
        onDismiss={onDismiss}
      >
        <button type="button" onClick={onStop} disabled={run.stopping} className={LIMIT_BUTTON}>
          {run.stopping ? "Stopping…" : "Stop"}
        </button>
      </TerminalNoticeBar>
    );
  }
  const problems = problemsText(run);
  return (
    <TerminalNoticeBar
      testId="storage-cleaning-bar"
      tone={problems || freed === 0 ? "var(--accent-amber)" : "var(--accent-green)"}
      headline={afterRun(run, disk).title}
      aside={disk && `${formatDisk(disk.free)} free on ${where}`}
      detail={[problems, freed > 0 && "You can run the command again."].filter(Boolean).join(" ")}
      onDismiss={onDismiss}
    >
      <button type="button" onClick={onSee} className={LIMIT_BUTTON}>
        See what was cleaned
      </button>
    </TerminalNoticeBar>
  );
}
