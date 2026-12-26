import { grewMostText, outlookText } from "../../diskOutlook";
import { useDisk } from "../../store/disk";

// Sooner than this is worth more than a glance.
const SOON_DAYS = 14;

/** What fills the disk, and when it's full if that goes on. */
export function DiskOutlook() {
  const { outlook, items, earlier } = useDisk();
  const now = Date.now();
  const pace = outlook ? outlookText(outlook, now) : "";
  const grew = grewMostText(items, earlier, now);
  if (!pace && !grew) return null;
  const isSoon = (outlook?.fullInDays ?? Infinity) < SOON_DAYS;
  return (
    <div className="flex flex-col gap-1 text-pretty text-[13px] tabular-nums text-[var(--text-secondary)]">
      {pace && <p className={isSoon ? "text-[var(--accent-amber-text)]" : ""}>{pace}</p>}
      {grew && <p>{grew}</p>}
    </div>
  );
}
