import { itemTitle, type DiskItem, type DiskPart } from "../../diskItems";
import { formatDisk } from "../../formatDisk";
import { useDiskRoot } from "../../hooks/useDiskRoot";
import { plural } from "../../projectArchive";
import { DiskRevealButton } from "./DiskRevealButton";

const SHOWN = 8;

/** The folders that go with an item, to look at before saying yes. */
export function DiskItemParts({ item, parts }: { item: DiskItem; parts: DiskPart[] }) {
  const root = useDiskRoot(item);
  const more = parts.length - SHOWN;

  return (
    <ul aria-label={`Folders of ${itemTitle(item)}`} className="mb-1.5 text-[12px] text-[var(--text-muted)]">
      {parts.slice(0, SHOWN).map(({ path, bytes }) => (
        <li key={path} className="flex min-h-7 items-center gap-3 pl-[26px]">
          <span className="min-w-0 flex-1 select-text truncate" title={path}>
            {path}
          </span>
          <span className="w-16 shrink-0 text-right tabular-nums">{formatDisk(bytes)}</span>
          {root ? (
            <DiskRevealButton path={`${root}/${path}`} name={path} />
          ) : (
            <span aria-hidden className="w-7 shrink-0" />
          )}
        </li>
      ))}
      {more > 0 && <li className="flex min-h-7 items-center pl-[26px]">and {plural(more, "more folder")}</li>}
    </ul>
  );
}
