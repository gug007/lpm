import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { DuplicateSpace } from "../../bridge/commands";
import { isLow, type DuplicateSpaceInfo } from "../diskSpace";
import { peerSlugOf } from "../peer/markers";
import { useDisk } from "../store/disk";
import { formatDisk } from "../formatDisk";
import { DiskSpaceModal } from "./disk/DiskSpaceModal";
import { HardDriveIcon } from "./icons";
import { TEXT_ACTION } from "./ui/buttons";

/** The Duplicate dialog's footer note: what the copies take and the room left
 *  where they go, amber when they'd leave the disk low. */
export function DuplicateSpaceLine({
  project,
  worktree,
  count,
  noun,
  where,
}: {
  // The project the copies are made from: where they go is beside it.
  project: string;
  worktree: boolean;
  count: number;
  noun: string;
  // "this Mac", or the paired computer's name.
  where: string;
}) {
  const [space, setSpace] = useState<DuplicateSpaceInfo | null>(null);
  const [freeing, setFreeing] = useState(false);

  useEffect(() => setSpace(null), [project, worktree]);

  // Again once the Disk space page closes: there may be room now.
  useEffect(() => {
    let current = true;
    if (!project) return;
    DuplicateSpace(project, worktree)
      .then((s) => current && setSpace(s))
      .catch(() => current && setSpace(null));
    return () => {
      current = false;
    };
  }, [project, worktree, freeing]);

  if (!space) return null;
  const need = (space.bytes ?? 0) * count;
  const low = isLow(space, need);
  const free = `${low ? "only " : ""}${formatDisk(space.free)} free on ${where}`;
  const text =
    low && need > space.free
      ? `Needs about ${formatDisk(need)}, but only ${formatDisk(space.free)} is free on ${where}`
      : space.bytes === null
        ? `Shares unchanged files · ${free}`
        : `About ${formatDisk(need)}${count > 1 ? ` for ${count} ${noun}` : ""} · ${free}`;

  const freeUp = () => {
    useDisk.getState().show(peerSlugOf(project) ?? "");
    setFreeing(true);
  };

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2 self-center text-[12px]">
      <p
        className={`flex min-w-0 items-center gap-1.5 ${low ? "text-[var(--accent-amber-text)]" : "text-[var(--text-muted)]"}`}
        title={
          space.bytes === null
            ? "This disk clones files, so a copy takes room only as it changes."
            : `${formatDisk(space.free)} of ${formatDisk(space.total)} is free.`
        }
      >
        {low ? <AlertTriangle size={13} className="shrink-0" /> : <HardDriveIcon size={13} />}
        <span className={low ? "text-pretty" : "truncate"}>{text}</span>
      </p>
      {(low || freeing) && (
        <button type="button" onClick={freeUp} className={`${TEXT_ACTION} shrink-0`}>
          Free up space
        </button>
      )}
      <DiskSpaceModal open={freeing} onClose={() => setFreeing(false)} />
    </div>
  );
}
