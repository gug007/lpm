import { useState } from "react";
import { bytesOf, formatDisk, wouldClean } from "../../diskItems";
import { DISK_GROUP_NAMES } from "../../diskGroups";
import { plural } from "../../projectArchive";
import { useDisk } from "../../store/disk";
import { DiskCleanedRow } from "./DiskCleanedRow";
import { DiskDisclosure } from "./DiskDisclosure";

/** What an automatic cleanup would delete if it came now, by what the check
 *  just found. */
export function DiskWouldClean({ unusedDays }: { unusedDays: number }) {
  const { items, checkedAt, run } = useDisk();
  const [open, setOpen] = useState(false);
  if (checkedAt === null || run) return null;
  const going = wouldClean(items, unusedDays, Date.now());
  if (going.length === 0) {
    return (
      <p className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
        Right now it would clean nothing: you used it all in the last {plural(unusedDays, "day")}.
      </p>
    );
  }
  return (
    <DiskDisclosure title={`Right now it would clean about ${formatDisk(bytesOf(going))}`} open={open} onToggle={() => setOpen(!open)}>
      {going.map((item) => (
        <DiskCleanedRow key={item.id} name={item.name} kind={DISK_GROUP_NAMES[item.group]} bytes={item.bytes} />
      ))}
    </DiskDisclosure>
  );
}
