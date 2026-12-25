import { useRef, useState } from "react";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { formatDisk, itemNote, keepPlace, type DiskItemRow as Item } from "../../diskItems";
import { useDisk } from "../../store/disk";
import { ICON_ACTION } from "../ui/buttons";
import { DiskCheckbox } from "./DiskCheckbox";
import { DiskItemMenu } from "./DiskItemMenu";
import { DiskItemParts } from "./DiskItemParts";

/** One thing to clean: its tick, what exactly goes and what else to do with it. */
export function DiskItemRow({ item, now }: { item: Item; now: number }) {
  const pick = useDisk((s) => s.pick);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const place = keepPlace(item);
  const parts = item.parts ?? [];
  const note = itemNote(item, now);
  const said = (
    <span className="@container min-w-0 flex-1">
      <span className="flex flex-col gap-0.5 py-1.5 @xs:flex-row @xs:gap-3">
        <span className="min-w-0 truncate text-[var(--text-primary)] @xs:flex-1" title={item.name}>
          {item.name}
        </span>
        <span className="min-w-0 truncate text-[var(--text-muted)] @xs:flex-1" title={note}>
          {note}
        </span>
      </span>
    </span>
  );

  return (
    <li>
      <div className="group/item flex items-center gap-3 text-[12px]">
        {item.busy ? (
          <span className="flex min-h-8 min-w-0 flex-1 items-center gap-3 pl-[26px]">{said}</span>
        ) : (
          <DiskCheckbox
            state={item.checked ? "all" : "none"}
            onToggle={(on) => pick([item.id], on)}
            className="min-h-8 gap-3"
          >
            {said}
          </DiskCheckbox>
        )}
        {place ? (
          <button
            ref={menuButton}
            type="button"
            aria-label={`More for ${item.name}`}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className={`${ICON_ACTION} -mr-2 ${menuOpen ? "" : "opacity-0 focus-visible:opacity-100 group-hover/item:opacity-100"}`}
          >
            <MoreHorizontal size={15} />
          </button>
        ) : (
          <span aria-hidden className="w-5 shrink-0" />
        )}
        <span className="w-16 shrink-0 text-right tabular-nums text-[var(--text-secondary)]">{formatDisk(item.bytes)}</span>
        {parts.length > 0 ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} the folders of ${item.name}`}
            onClick={() => setOpen(!open)}
            className={ICON_ACTION}
          >
            <ChevronRight size={14} className={`transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
          </button>
        ) : (
          <span aria-hidden className="w-7 shrink-0" />
        )}
      </div>
      {open && <DiskItemParts item={item} parts={parts} />}
      {menuOpen && place && menuButton.current && (
        <DiskItemMenu
          item={item}
          place={{ id: place, name: item.name }}
          anchor={menuButton.current}
          onClose={() => setMenuOpen(false)}
        />
      )}
    </li>
  );
}
