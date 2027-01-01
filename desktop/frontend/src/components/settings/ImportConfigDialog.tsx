import { FileText } from "lucide-react";
import { useState } from "react";
import { EXPORT_EXTRA_NAME } from "../../configExport";
import { addedDetail, importDetail, importReplaces, type ImportPreview } from "../../configImport";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { TEXT_ACTION } from "../ui/buttons";
import { ImportItemRow } from "./ImportItemRow";

const LIST =
  "divide-y divide-[var(--border)] overflow-hidden rounded-[9px] border border-[var(--border)] bg-[var(--bg-secondary)]";
const HEAD = "mb-1.5 mt-4 flex min-h-6 items-center gap-1 text-xs text-[var(--text-muted)]";
const COUNT = "text-[var(--text-secondary)]";

// What the chosen file would bring in, and which of the things that exist already
// it replaces. Nothing changes until Import. Mounted while open, so every choice
// starts at Keep mine.
export function ImportConfigDialog({
  preview,
  onCancel,
  onConfirm,
}: {
  preview: ImportPreview;
  onCancel: () => void;
  onConfirm: (replace: string[]) => void;
}) {
  const [replace, setReplace] = useState<ReadonlySet<string>>(new Set());
  const { fresh, taken, adds } = preview;
  const added = fresh.length + adds.length;
  const all = replace.size === taken.length;

  const choose = (id: string, on: boolean) =>
    setReplace((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <ConfirmDialog
      open
      title="Import config"
      widthClassName="w-[440px]"
      body={
        <>
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <FileText size={13} aria-hidden className="shrink-0" />
            <span className="min-w-0 truncate" title={preview.path}>
              {preview.file}
            </span>
          </div>
          <div className="-mr-2 max-h-[45vh] overflow-y-auto pr-2">
            {added > 0 && (
              <section aria-label="New">
                <div className={HEAD}>
                  New <span className={COUNT}>{added}</span>
                </div>
                <ul className={LIST}>
                  {fresh.map((item) => (
                    <ImportItemRow key={item.id} name={item.name} detail={importDetail(item)} />
                  ))}
                  {adds.map((item) => (
                    <ImportItemRow key={item.kind} name={EXPORT_EXTRA_NAME[item.kind]} detail={addedDetail(item)} />
                  ))}
                </ul>
              </section>
            )}
            {taken.length > 0 && (
              <section aria-label="You already have">
                <div className={HEAD}>
                  You already have <span className={COUNT}>{taken.length}</span>
                  {taken.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setReplace(all ? new Set() : new Set(taken.map((item) => item.id)))}
                      className={`${TEXT_ACTION} ml-auto`}
                    >
                      {all ? "Keep all mine" : "Replace all"}
                    </button>
                  )}
                </div>
                <ul className={LIST}>
                  {taken.map((item) => (
                    <ImportItemRow
                      key={item.id}
                      name={item.name}
                      detail={importDetail(item)}
                      replace={replace.has(item.id)}
                      onReplace={(on) => choose(item.id, on)}
                    />
                  ))}
                </ul>
              </section>
            )}
          </div>
          {added + taken.length === 0 && (
            <p className="mt-3 text-xs">There are no projects or templates in this file.</p>
          )}
          <p className="mt-3.5 text-xs leading-normal text-[var(--text-muted)]">{importReplaces(preview)}</p>
        </>
      }
      confirmLabel="Import"
      onCancel={onCancel}
      onConfirm={() => onConfirm([...replace])}
    />
  );
}
