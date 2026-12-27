import type { main } from "../../bridge/models";
import { basename, dirname } from "../path";
import type { FileLines } from "../todoResult";
import { DEFAULT_STATUS, STATUS_DISPLAY } from "./changedFileStatus";
import { isNewFile } from "./files/discardTarget";
import { LineCounts } from "./LineCounts";

export function DiscardFileRow({ file, lines }: { file: main.ChangedFile; lines?: FileLines }) {
  const status = STATUS_DISPLAY[file.status] ?? DEFAULT_STATUS;
  const folder = file.path.includes("/") ? dirname(file.path) : "";
  return (
    <li title={file.path} className="flex items-baseline gap-2 px-2.5 py-1 text-xs">
      <span className={`w-3 shrink-0 text-center text-[11px] font-bold ${status.color}`}>{status.label}</span>
      <span className="max-w-[70%] shrink-0 truncate text-[var(--text-primary)]">{basename(file.path)}</span>
      <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--text-muted)]">{folder}</span>
      {isNewFile(file) && <span className="shrink-0 text-[11px] text-[var(--accent-red-text)]">deleted</span>}
      {lines && <LineCounts added={lines.added} removed={lines.removed} className="shrink-0 text-[11px]" />}
    </li>
  );
}
