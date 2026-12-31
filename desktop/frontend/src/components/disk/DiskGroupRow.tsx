import { useId, useState } from "react";
import { ChevronRight } from "lucide-react";
import { growthText } from "../../diskGrowth";
import { recentBytes, type DiskGroupRow as Group } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { useDisk } from "../../store/disk";
import { ICON_ACTION } from "../ui/buttons";
import { DiskCheckbox } from "./DiskCheckbox";
import { DiskItemRow } from "./DiskItemRow";

/** One kind of thing to clean, with a tick for all of it and, unfolded, one for
 *  each. */
export function DiskGroupRow({ group }: { group: Group }) {
  const pick = useDisk((s) => s.pick);
  const earlier = useDisk((s) => s.earlier);
  const picks = useDisk((s) => s.picks);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const { id, name, text, items, bytes, chosen, state, single } = group;
  const now = Date.now();
  const grew = growthText(items, earlier, now);
  // One with only its old part picked is ticked all the same.
  const isAll = items.every((item) => item.checked || item.busy);
  const recent = recentBytes(group, picks, now);
  const said = (
    <span className="min-w-0">
      <span className="block text-[13px] font-medium text-[var(--text-primary)]">{name}</span>
      <span className="block text-[12px] text-[var(--text-muted)]">{text}</span>
      {grew && <span className="block text-[12px] text-[var(--text-secondary)]">{grew}</span>}
      {recent > 0 && (
        <span className="block text-[12px] text-[var(--text-primary)]">
          {formatDisk(recent)} stays, you used it in the last day
        </span>
      )}
    </span>
  );

  return (
    <div>
      <div className="flex items-center gap-3 py-2 pl-4 pr-2.5">
        {single ? (
          <span className="flex min-h-11 min-w-0 flex-1 items-center pl-7">{said}</span>
        ) : (
          <DiskCheckbox
            state={state}
            onToggle={() => pick(id, !isAll)}
            className="min-h-11 gap-3.5"
          >
            {said}
          </DiskCheckbox>
        )}
        <span
          className={`shrink-0 text-[13px] tabular-nums ${state === "none" ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]"}`}
        >
          {state === "some" ? `${formatDisk(chosen)} of ${formatDisk(bytes)}` : formatDisk(bytes)}
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${open ? "Hide" : "Show"} what is in ${name}`}
          onClick={() => setOpen(!open)}
          className={ICON_ACTION}
        >
          <ChevronRight size={15} className={`transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
        </button>
      </div>
      {open && (
        <ul id={listId} className="pb-3 pl-11 pr-2.5">
          {items.map((item) => (
            <DiskItemRow key={item.id} item={item} now={now} />
          ))}
        </ul>
      )}
    </div>
  );
}
