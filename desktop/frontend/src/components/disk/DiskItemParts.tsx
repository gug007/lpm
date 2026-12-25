import { FolderOpen } from "lucide-react";
import { RevealInFinder } from "../../../bridge/commands";
import { formatDisk, type DiskItem, type DiskPart } from "../../diskItems";
import { revealLabel } from "../../machineWords";
import { toast } from "../../notifications/toast";
import { useDiskRoot } from "../../hooks/useDiskRoot";
import { plural } from "../../projectArchive";
import { ICON_ACTION } from "../ui/buttons";

const SHOWN = 8;

/** The folders that go with an item, to look at before saying yes. */
export function DiskItemParts({ item, parts }: { item: DiskItem; parts: DiskPart[] }) {
  const root = useDiskRoot(item);
  const more = parts.length - SHOWN;
  const reveal = (path: string) =>
    void RevealInFinder(`${root}/${path}`).catch(() => toast.error("That folder isn't there any more"));

  return (
    <ul aria-label={`Folders of ${item.name}`} className="mb-1.5 text-[12px] text-[var(--text-muted)]">
      {parts.slice(0, SHOWN).map(({ path, bytes }) => (
        <li key={path} className="flex min-h-7 items-center gap-3 pl-[26px]">
          <span className="min-w-0 flex-1 select-text truncate" title={path}>
            {path}
          </span>
          <span className="w-16 shrink-0 text-right tabular-nums">{formatDisk(bytes)}</span>
          {root ? (
            <button
              type="button"
              title={revealLabel()}
              aria-label={`${revealLabel()}: ${path}`}
              onClick={() => reveal(path)}
              className={ICON_ACTION}
            >
              <FolderOpen size={13} />
            </button>
          ) : (
            <span aria-hidden className="w-7 shrink-0" />
          )}
        </li>
      ))}
      {more > 0 && <li className="flex min-h-7 items-center pl-[26px]">and {plural(more, "more folder")}</li>}
    </ul>
  );
}
