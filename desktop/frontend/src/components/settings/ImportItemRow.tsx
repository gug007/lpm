import { importDetail, type ImportItem } from "../../configImport";
import { ImportKeepChoice } from "./ImportKeepChoice";

// One project, template or folder in the chosen file. With `onReplace` it exists
// here already and has a choice to make.
export function ImportItemRow({
  item,
  replace = false,
  onReplace,
}: {
  item: ImportItem;
  replace?: boolean;
  onReplace?: (on: boolean) => void;
}) {
  const detail = importDetail(item);
  return (
    <li className="flex min-h-9 items-center gap-2 py-1 pl-[11px] pr-1.5">
      <span className="min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]" title={item.name}>
        {item.name}
      </span>
      <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-muted)]" title={detail}>
        {detail}
      </span>
      {onReplace && <ImportKeepChoice name={item.name} replace={replace} onChange={onReplace} />}
    </li>
  );
}
