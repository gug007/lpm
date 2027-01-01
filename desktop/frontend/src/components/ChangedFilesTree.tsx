import { memo, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { main } from "../../bridge/models";
import { UndoIcon } from "./icons";
import { BASE_LEFT_PX, INDENT_PX, TreeChevron } from "./treeRow";
import type { FileChanges } from "../commitParts";
import { ChangedFileRow } from "./ChangedFileRow";
import { TriStateCheckbox } from "./TriStateCheckbox";
import { checkState, type CheckState } from "./checkState";
import { FLAT_LIST_MAX, flatRows, selectedCounts, visibleRows, type TreeRowEntry } from "./changedTreeRows";
import { buildTree, fileDescendants, type FolderNode } from "./changedTree";

type ChangedFile = main.ChangedFile;

export { DEFAULT_STATUS, STATUS_DISPLAY } from "./changedFileStatus";
export { CheckboxBox } from "./CheckboxBox";
export { TriStateCheckbox } from "./TriStateCheckbox";
export { checkState, type CheckState } from "./checkState";

// Collapsed rows are about this tall; the virtualizer measures the real ones,
// an open inline diff included.
const ROW_ESTIMATE_PX = 26;
const NONE: ReadonlySet<string> = new Set();

interface ChangedFilesTreeProps {
  // The scrolling box the tree sits in; only the rows in its view mount.
  scrollRef: RefObject<HTMLDivElement | null>;
  files: ChangedFile[];
  selected: Set<string>;
  // The selected files that go in with some of their changes left out.
  partial?: ReadonlySet<string>;
  collapsed: Set<string>;
  expandedFile: string | null;
  diffContent: string;
  diffLoading: boolean;
  // The open file's changes, and which are ticked when they were picked one by one.
  changes?: FileChanges | null;
  ticked?: ReadonlySet<number> | null;
  onToggleChange?: (index: number) => void;
  busy: boolean;
  onToggleFile: (path: string) => void;
  onSetSelection: (paths: string[], select: boolean) => void;
  onToggleCollapse: (path: string) => void;
  onClickFile: (path: string) => void;
  onDiscardFile: (path: string) => void;
  onDiscardFolder: (info: { name: string; paths: string[] }) => void;
  // Lines each file adds and removes, by path; null until counted.
  lineCounts?: ReadonlyMap<string, FileLines> | null;
  // Files with edits in an open tab that aren't on disk.
  unsaved?: ReadonlySet<string>;
}

export interface FileLines {
  added: number;
  removed: number;
}

export interface RowHandlers {
  toggleFile: (path: string) => void;
  toggleChange: (index: number) => void;
  setSelection: (paths: string[], select: boolean) => void;
  toggleCollapse: (path: string) => void;
  clickFile: (path: string) => void;
  discardFile: (path: string) => void;
  discardFolder: (info: { name: string; paths: string[] }) => void;
}

export function ChangedFilesTree(props: ChangedFilesTreeProps) {
  const { files, selected, partial = NONE, unsaved = NONE, collapsed, expandedFile, diffContent, diffLoading, busy } = props;
  const tree = useMemo(() => buildTree(files), [files]);
  const counts = useMemo(() => selectedCounts(tree, selected), [tree, selected]);
  const inPart = useMemo(() => selectedCounts(tree, partial), [tree, partial]);
  // The rows are memoized and reach the caller's latest handlers through this
  // ref, so a parent render with fresh closures (a keystroke in the message)
  // leaves them alone.
  const latest = useRef(props);
  latest.current = props;
  const handlers = useMemo<RowHandlers>(
    () => ({
      toggleFile: (path) => latest.current.onToggleFile(path),
      toggleChange: (index) => latest.current.onToggleChange?.(index),
      setSelection: (paths, select) => latest.current.onSetSelection(paths, select),
      toggleCollapse: (path) => latest.current.onToggleCollapse(path),
      clickFile: (path) => latest.current.onClickFile(path),
      discardFile: (path) => latest.current.onDiscardFile(path),
      discardFolder: (info) => latest.current.onDiscardFolder(info),
    }),
    [],
  );

  const flat = files.length <= FLAT_LIST_MAX;
  const rows = useMemo(
    () => (flat ? flatRows(tree) : visibleRows(tree, collapsed)),
    [flat, tree, collapsed],
  );
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => props.scrollRef.current,
    estimateSize: () => ROW_ESTIMATE_PX,
    getItemKey: (index) => rows[index].node.path,
    overscan: 10,
  });

  const renderRow = ({ node, depth }: TreeRowEntry): ReactNode => {
    if (node.kind === "file") {
      const expanded = expandedFile === node.path;
      return (
        <ChangedFileRow
          node={node}
          depth={depth}
          dir={flat ? parentDir(node.path) : null}
          lines={props.lineCounts?.get(node.path) ?? null}
          state={partial.has(node.path) ? "some" : selected.has(node.path) ? "all" : "none"}
          unsaved={unsaved.has(node.path)}
          expanded={expanded}
          diffContent={expanded ? diffContent : ""}
          diffLoading={expanded && diffLoading}
          changes={(expanded && props.changes) || null}
          ticked={(expanded && props.ticked) || null}
          busy={busy}
          handlers={handlers}
        />
      );
    }
    return (
      <FolderRow
        node={node}
        depth={depth}
        isOpen={!collapsed.has(node.path)}
        state={inPart.get(node.path) ? "some" : checkState(counts.get(node.path) ?? 0, node.fileCount)}
        busy={busy}
        handlers={handlers}
      />
    );
  };

  return (
    <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
      {virtualizer.getVirtualItems().map((item) => (
        <div
          key={item.key}
          data-index={item.index}
          ref={virtualizer.measureElement}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            transform: `translateY(${item.start}px)`,
          }}
        >
          {renderRow(rows[item.index])}
        </div>
      ))}
    </div>
  );
}

const FolderRow = memo(function FolderRow({
  node,
  depth,
  isOpen,
  state,
  busy,
  handlers,
}: {
  node: FolderNode;
  depth: number;
  isOpen: boolean;
  state: CheckState;
  busy: boolean;
  handlers: RowHandlers;
}) {
  return (
    <div
      onClick={() => handlers.toggleCollapse(node.path)}
      style={{ paddingLeft: `${depth * INDENT_PX + BASE_LEFT_PX}px` }}
      className="group flex cursor-pointer items-center gap-2 py-[5px] pr-2.5 transition-colors hover:bg-[var(--bg-hover)]"
    >
      <TreeChevron open={isOpen} />
      <TriStateCheckbox
        state={state}
        onToggle={() => handlers.setSelection(fileDescendants(node), state !== "all")}
        disabled={busy}
        stopPropagation
      />
      <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-primary)]">
        {node.name}
      </span>
      <button
        onClick={(e) => {
          e.stopPropagation();
          handlers.discardFolder({ name: node.name, paths: fileDescendants(node) });
        }}
        disabled={busy}
        title="Discard all changes in this folder"
        className="shrink-0 rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--accent-red-text)] group-hover:opacity-100 focus-visible:opacity-100 disabled:cursor-not-allowed disabled:opacity-0"
      >
        <UndoIcon />
      </button>
      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
        {node.fileCount}
      </span>
    </div>
  );
});

function parentDir(path: string): string {
  const cut = path.lastIndexOf("/");
  return cut > 0 ? path.slice(0, cut) : "";
}
