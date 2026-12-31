import { useRef, useState } from "react";
import { ChevronRight, MoreHorizontal } from "lucide-react";
import { canChooseAge } from "../../diskAge";
import { isSimulator } from "../../diskGroups";
import { growthText } from "../../diskGrowth";
import { isAddedFolder, itemNote, itemTitle, keepPlace, type DiskItemRow as Item } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { canGoAlone, useDisk } from "../../store/disk";
import { ICON_ACTION } from "../ui/buttons";
import { DiskAgeChoice } from "./DiskAgeChoice";
import { DiskCheckbox } from "./DiskCheckbox";
import { DiskItemMenu } from "./DiskItemMenu";
import { DiskItemParts } from "./DiskItemParts";
import { DiskSimulatorApps } from "./DiskSimulatorApps";

/** One thing to clean: its tick, what exactly goes and what else to do with it. */
export function DiskItemRow({ item, now }: { item: Item; now: number }) {
  const pick = useDisk((s) => s.pick);
  const earlier = useDisk((s) => s.earlier);
  const picks = useDisk((s) => s.picks);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const canClean = useDisk((s) => canGoAlone(s, item));
  const hasMenu = canClean || keepPlace(item) !== null || isAddedFolder(item.id);
  const title = itemTitle(item);
  const parts = item.parts ?? [];
  const hasApps = isSimulator(item.group);
  const note = [itemNote(item, now), growthText([item], earlier, now)].filter(Boolean).join(" · ");
  const said = (
    <span className="@container min-w-0 flex-1">
      <span className="flex flex-col gap-0.5 py-1.5 @xs:flex-row @xs:gap-3">
        <span className="min-w-0 truncate text-[var(--text-primary)] @xs:flex-1" title={title}>
          {item.name}
          {item.folder && <span className="text-[var(--text-secondary)]"> · {item.folder}</span>}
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
            onToggle={(on) => pick(item.group, on, [item])}
            className="min-h-8 gap-3"
          >
            {said}
          </DiskCheckbox>
        )}
        {hasMenu ? (
          <button
            ref={menuButton}
            type="button"
            aria-label={`More for ${title}`}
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
        <span className="w-16 shrink-0 text-right tabular-nums text-[var(--text-secondary)]">{formatDisk(item.checked ? item.going.bytes : item.bytes)}</span>
        {parts.length > 0 || hasApps ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} the ${hasApps ? "apps in" : "folders of"} ${title}`}
            onClick={() => setOpen(!open)}
            className={ICON_ACTION}
          >
            <ChevronRight size={14} className={`transition-transform motion-reduce:transition-none ${open ? "rotate-90" : ""}`} />
          </button>
        ) : (
          <span aria-hidden className="w-7 shrink-0" />
        )}
      </div>
      {item.checked && canChooseAge(item, picks) && <DiskAgeChoice item={item} />}
      {open && (hasApps ? <DiskSimulatorApps item={item} /> : <DiskItemParts item={item} parts={parts} />)}
      {menuOpen && menuButton.current && (
        <DiskItemMenu item={item} anchor={menuButton.current} onClose={() => setMenuOpen(false)} />
      )}
    </li>
  );
}
