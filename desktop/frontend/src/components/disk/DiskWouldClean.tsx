import { useState } from "react";
import type { AutoCleanup } from "../../autoCleanup";
import { wouldClean } from "../../autoCleanupItems";
import { DISK_GROUP_NAMES } from "../../diskGroups";
import { bytesOf, itemTitle } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import type { DiskPicks } from "../../diskPicks";
import { plural } from "../../projectArchive";
import { useDisk } from "../../store/disk";
import { DiskCleanedRow } from "./DiskCleanedRow";
import { DiskDisclosure } from "./DiskDisclosure";

/** What an automatic cleanup would delete if it came now, by what the check
 *  just found. */
export function DiskWouldClean({ settings, picks }: { settings: AutoCleanup; picks: DiskPicks }) {
  const { items, checkedAt, run, disk } = useDisk();
  const [open, setOpen] = useState(false);
  if (checkedAt === null || run) return null;
  const now = Date.now();
  const goingFor = (unusedDays: number) => wouldClean(items, picks, { ...settings, unusedDays }, now, disk?.free ?? null);
  const going = goingFor(settings.unusedDays);
  if (going.length === 0) {
    const isRecent = goingFor(0).some((item) => item.group !== "caches");
    return (
      <p className="px-4 py-3 text-[13px] text-[var(--text-secondary)]">
        Right now it would clean nothing
        {isRecent && `: you used it all in the last ${plural(settings.unusedDays, "day")}`}.
      </p>
    );
  }
  return (
    <DiskDisclosure title={`Right now it would clean about ${formatDisk(bytesOf(going))}`} open={open} onToggle={() => setOpen(!open)}>
      {going.map((item) => (
        <DiskCleanedRow key={item.id} name={itemTitle(item)} kind={DISK_GROUP_NAMES[item.group]} bytes={item.bytes} />
      ))}
    </DiskDisclosure>
  );
}
