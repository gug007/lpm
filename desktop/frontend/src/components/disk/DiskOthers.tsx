import { useEffect, useState } from "react";
import { formatDisk } from "../../diskItems";
import { useDisk } from "../../store/disk";
import { useDiskOthers } from "../../store/diskOthers";
import { CARD_CLASS } from "../ui/fields";
import { DiskDisclosure } from "./DiskDisclosure";

/** What takes the rest of the disk, for reading only. Measured once it's open. */
export function DiskOthers({ machine }: { machine: string }) {
  const [open, setOpen] = useState(false);
  const { others, failed, measure, stop } = useDiskOthers();
  const disk = useDisk((s) => s.disk);

  useEffect(() => {
    if (!open) return;
    void measure(machine);
    return stop;
  }, [open, machine, measure, stop]);

  const rows = [...(others ?? [])].sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));
  const known = rows.length > 0 && rows.every((o) => o.bytes !== undefined);
  const rest = known && disk ? disk.total - disk.free - rows.reduce((n, o) => n + (o.bytes ?? 0), 0) : 0;
  const size = (bytes: number | null | undefined) =>
    bytes === undefined ? "Measuring…" : bytes === null ? "Couldn't be read" : formatDisk(bytes);

  return (
    <section className={CARD_CLASS}>
      <DiskDisclosure title="What takes the rest of the disk" open={open} onToggle={() => setOpen(!open)}>
        <li className="text-pretty text-[var(--text-muted)]">
          Everything in these places, also what's listed above. lpm doesn't delete anything from here.
        </li>
        {failed && <li className="text-[var(--text-secondary)]">Couldn't look at the disk.</li>}
        {!others && !failed && <li className="text-[var(--text-secondary)]">Looking…</li>}
        {rows.map((other) => (
          <li key={other.id} className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{other.name}</span>
            <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">{size(other.bytes)}</span>
          </li>
        ))}
        {rest > 0 && (
          <li className="flex items-baseline gap-3 text-[var(--text-muted)]">
            <span className="min-w-0 flex-1">Everything else, not checked: the system, apps and your own files</span>
            <span className="shrink-0 tabular-nums">{formatDisk(rest)}</span>
          </li>
        )}
      </DiskDisclosure>
    </section>
  );
}
