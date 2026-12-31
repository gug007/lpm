import { useEffect, useState } from "react";
import { useDisk } from "../../store/disk";
import { useDiskOthers } from "../../store/diskOthers";
import { CARD_CLASS } from "../ui/fields";
import { DiskDisclosure } from "./DiskDisclosure";
import { DiskOtherLine } from "./DiskOtherLine";
import { DiskRest } from "./DiskRest";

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

  return (
    <section className={CARD_CLASS}>
      <DiskDisclosure title="What takes the rest of the disk" open={open} onToggle={() => setOpen(!open)}>
        <li className="text-pretty text-[var(--text-muted)]">
          Everything in these places, also what's listed above. lpm doesn't delete anything from here.
        </li>
        {failed && <li className="text-[var(--text-secondary)]">Couldn't look at the disk.</li>}
        {!others && !failed && <li className="text-[var(--text-secondary)]">Looking…</li>}
        {rows.map((other) => (
          <DiskOtherLine key={other.id} other={other} />
        ))}
        {rest > 0 && <DiskRest machine={machine} bytes={rest} />}
      </DiskDisclosure>
    </section>
  );
}
