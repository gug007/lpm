import { useState } from "react";
import { formatDisk, leftAloneTitle, type DiskPlace, type LeftAlone } from "../../diskItems";
import { toast } from "../../notifications/toast";
import { useDisk } from "../../store/disk";
import { TEXT_ACTION } from "../ui/buttons";
import { CARD_CLASS } from "../ui/fields";
import { DiskDisclosure } from "./DiskDisclosure";

/** What lpm doesn't offer to clean for now, and why. */
export function DiskLeftAlone({ left }: { left: LeftAlone[] }) {
  const { held, allow } = useDisk();
  const [open, setOpen] = useState(false);
  const allowAgain = (place: DiskPlace) =>
    allow(place).catch((err: unknown) =>
      toast.error(`Couldn't save that: ${err instanceof Error ? err.message : String(err)}`),
    );

  return (
    <section className={CARD_CLASS}>
      <DiskDisclosure title={leftAloneTitle(left, held)} open={open} onToggle={() => setOpen(!open)}>
        {left.map((place) => (
          <li key={place.id} className="flex min-h-6 items-center gap-3">
            <span className="min-w-0 flex-1 text-pretty">
              <span className="font-medium text-[var(--text-primary)]">{place.name}</span>{" "}
              <span className="text-[var(--text-muted)]">{place.why}</span>
            </span>
            {place.kept && (
              <button type="button" className={`${TEXT_ACTION} -mr-1.5 shrink-0`} onClick={() => void allowAgain(place)}>
                Allow again
              </button>
            )}
            {!!held[place.id] && (
              <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">{formatDisk(held[place.id]!)}</span>
            )}
          </li>
        ))}
      </DiskDisclosure>
    </section>
  );
}
