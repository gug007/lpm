import { formatDisk } from "../../formatDisk";
import { useDiskOthers } from "../../store/diskOthers";
import { TEXT_ACTION } from "../ui/buttons";
import { DiskRevealButton } from "./DiskRevealButton";

const SAID = {
  looking: "Looking through the rest of the disk. This can take a few minutes…",
  older: "Update lpm on that computer to see what's in it.",
  failed: "Couldn't look through the rest of the disk.",
};

/** What nothing above accounts for and, once asked, the biggest folders in it.
 *  To look at only: lpm deletes none of them. */
export function DiskRest({ machine, bytes }: { machine: string; bytes: number }) {
  const { largest, lookFurther } = useDiskOthers();

  return (
    <>
      <li className="flex items-baseline gap-3 text-[var(--text-muted)]">
        <span className="min-w-0 flex-1">Everything else: the system, apps and your own files</span>
        {largest === null && (
          <button type="button" className={`${TEXT_ACTION} shrink-0`} onClick={() => void lookFurther(machine)}>
            See what's in it
          </button>
        )}
        <span className="shrink-0 tabular-nums">{formatDisk(bytes)}</span>
      </li>
      {typeof largest === "string" && <li className="text-[var(--text-secondary)]">{SAID[largest]}</li>}
      {Array.isArray(largest) && (
        <>
          <li className="text-pretty text-[var(--text-muted)]">
            {largest.length > 0 ? "The biggest folders in it." : "No big folders found in it."} Folders that need your
            permission, like Documents on a Mac, aren't looked in.
          </li>
          {largest.map((folder) => (
            <li key={folder.path} className="flex min-h-7 items-center gap-3 pl-3">
              <span className="min-w-0 flex-1 select-text truncate font-medium text-[var(--text-primary)]" title={folder.path}>
                {folder.name}
              </span>
              <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">{formatDisk(folder.bytes)}</span>
              {!machine && <DiskRevealButton path={folder.path} name={folder.name} className="-mr-2" />}
            </li>
          ))}
        </>
      )}
    </>
  );
}
