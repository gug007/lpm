import { memo } from "react";
import type { FileChanges } from "../commitParts";
import type { FileNode } from "./changedTree";
import type { FileLines, RowHandlers } from "./ChangedFilesTree";
import { DEFAULT_STATUS, STATUS_DISPLAY } from "./changedFileStatus";
import type { CheckState } from "./checkState";
import { CommitPartsDiff } from "./CommitPartsDiff";
import { DiffViewer } from "./DiffViewer";
import { UndoIcon } from "./icons";
import { LineCounts } from "./LineCounts";
import { TriStateCheckbox } from "./TriStateCheckbox";
import { BASE_LEFT_PX, DirtyDot, INDENT_PX } from "./treeRow";

export const ChangedFileRow = memo(function ChangedFileRow({
  node,
  depth,
  dir,
  lines,
  state,
  unsaved,
  expanded,
  diffContent,
  diffLoading,
  changes,
  ticked,
  busy,
  handlers,
}: {
  node: FileNode;
  depth: number;
  dir: string | null;
  lines: FileLines | null;
  state: CheckState;
  unsaved: boolean;
  expanded: boolean;
  diffContent: string;
  diffLoading: boolean;
  /** Its changes to tick one by one, once read; null when it only goes in whole. */
  changes: FileChanges | null;
  ticked: ReadonlySet<number> | null;
  busy: boolean;
  handlers: RowHandlers;
}) {
  const { label: statusLabel, color: statusClr } =
    STATUS_DISPLAY[node.file.status] ?? DEFAULT_STATUS;
  return (
    <div>
      <div
        style={{ paddingLeft: `${depth * INDENT_PX + BASE_LEFT_PX}px` }}
        className={`group flex items-center gap-2 py-[5px] pr-2.5 transition-colors hover:bg-[var(--bg-hover)] ${
          state === "none" ? "opacity-50" : ""
        }`}
      >
        <span className="w-3 shrink-0" />
        <TriStateCheckbox
          state={state}
          onToggle={() => handlers.toggleFile(node.path)}
          disabled={busy}
        />
        <span
          className={`w-3 shrink-0 text-center text-[11px] font-bold ${statusClr}`}
          title={node.file.status}
        >
          {statusLabel}
        </span>
        <span
          onClick={() => handlers.clickFile(node.path)}
          className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2"
        >
          <span className="min-w-0 truncate text-xs text-[var(--text-primary)]">{node.name}</span>
          {unsaved && (
            <span className="flex self-center">
              <DirtyDot />
            </span>
          )}
          {dir && (
            <span className="min-w-0 flex-1 truncate text-[11px] text-[var(--text-muted)]">{dir}</span>
          )}
        </span>
        {lines && <LineCounts added={lines.added} removed={lines.removed} className="shrink-0 text-[11px]" />}
        <button
          onClick={() => handlers.discardFile(node.path)}
          disabled={busy}
          title="Discard changes to this file"
          className="shrink-0 rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--accent-red-text)] group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed disabled:opacity-0"
        >
          <UndoIcon />
        </button>
        <button
          type="button"
          onClick={() => handlers.clickFile(node.path)}
          aria-expanded={expanded}
          aria-label={`${expanded ? "Hide" : "Show"} the diff of ${node.name}`}
          className={`shrink-0 text-[11px] text-[var(--text-muted)] transition-transform duration-150 hover:text-[var(--text-primary)] ${
            expanded ? "rotate-90" : ""
          }`}
        >
          &#9654;
        </button>
      </div>
      {expanded &&
        (changes && changes.changes.length > 1 ? (
          <CommitPartsDiff
            path={node.path}
            changes={changes}
            ticked={ticked}
            fileTicked={state !== "none"}
            busy={busy}
            onToggle={handlers.toggleChange}
          />
        ) : (
          <DiffViewer diff={diffContent} loading={diffLoading} filePath={node.path} />
        ))}
    </div>
  );
});
