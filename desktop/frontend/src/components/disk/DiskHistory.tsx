import { useState } from "react";
import { useDiskHistory } from "../../hooks/useDiskHistory";
import { DiskDisclosure } from "./DiskDisclosure";
import { DiskPastCleaning } from "./DiskPastCleaning";

/** Every cleanup lpm remembers: when, by whom and what went. */
export function DiskHistory({ machine }: { machine: string }) {
  const past = useDiskHistory(machine);
  const [open, setOpen] = useState(false);
  if (past.length === 0) return null;
  return (
    <DiskDisclosure title="Cleanup history" open={open} onToggle={() => setOpen(!open)}>
      {past.map((one) => (
        <DiskPastCleaning key={`${one.at}/${one.by}`} past={one} />
      ))}
    </DiskDisclosure>
  );
}
