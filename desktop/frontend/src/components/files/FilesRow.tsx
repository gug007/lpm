import { memo } from "react";
import { useStore } from "zustand";
import { enterHint } from "../../shortcutHints";
import { CheckboxBox, type CheckState } from "../ChangedFilesTree";
import { CheckIcon, UndoIcon } from "../icons";
import { BASE_LEFT_PX, DirtyDot, INDENT_PX, TreeChevron } from "../treeRow";
import { FileTypeIcon } from "./FileTypeIcon";
import { IGNORED_TEXT, decorationOf } from "./gitDecorations";
import { opensOnEnter, type TreeCursorStore } from "./treeCursor";
import type { Item } from "./treeModel";
import { ROW_PATH_ATTR } from "./useTreeUploads";

// The tree virtualizes on this height, so every row is pinned to it: sized by
// content, the status letter made file rows half a pixel taller than folders.
export const FILES_ROW_PX = 26;

// What Enter does with a file, at the line typed after its name.
export const openLabel = (line: number) => (line > 0 ? `Open at line ${line}` : "Open");

export interface RowTarget extends Item {
  x: number;
  y: number;
}

interface FilesRowProps {
  item: Item;
  name: string;
  depth: number;
  expanded?: boolean;
  loading?: boolean;
  error?: string | null;
  cursorStore: TreeCursorStore;
  dirty: boolean;
  // The git status of the file, or of the changes inside the folder.
  status?: string;
  // Matched by a .gitignore rule: the name greys, the icon keeps its colour.
  ignored?: boolean;
  onActivate: (item: Item) => void;
  onContextMenu: (target: RowTarget) => void;
  // Given only for rows that hold uncommitted changes.
  onDiscard?: (item: Item) => void;
  // Ticked off in a review: the row steps back, with a tick beside its status.
  viewed?: boolean;
  // Whether the row goes into a commit, where the rail picks what to commit.
  check?: CheckState;
  onCheck?: (item: Item, select: boolean) => void;
}

export const FilesRow = memo(function FilesRow({
  item,
  name,
  depth,
  expanded = false,
  loading = false,
  error = null,
  cursorStore,
  dirty,
  status,
  ignored = false,
  onActivate,
  onContextMenu,
  onDiscard,
  viewed = false,
  check,
  onCheck,
}: FilesRowProps) {
  const selected = useStore(cursorStore, (s) =>
    s.arrived.size > 0 ? s.arrived.has(item.path) : s.selectedPath === item.path,
  );
  const dropping = useStore(cursorStore, (s) => s.dropDir === item.path);
  // The keyboard cursor sits here and the list has focus.
  const cursor = useStore(cursorStore, (s) => s.listFocused && s.cursorPath === item.path);
  const enterRowId = useStore(cursorStore, (s) => (opensOnEnter(s, item.path) ? s.enterRowId : undefined));
  const enterLine = useStore(cursorStore, (s) => (enterRowId && !item.isDir ? s.enterLine : 0));
  const decoration = status ? decorationOf(status) : null;
  const nameClass = error
    ? "text-[var(--accent-red-text)]"
    : decoration
      ? `${decoration.text}${decoration.strike ? " line-through" : ""}`
      : ignored
        ? IGNORED_TEXT
        : selected
          ? "text-[var(--text-primary)]"
          : "text-[var(--text-secondary)]";
  return (
    <div
      id={enterRowId}
      role="treeitem"
      aria-level={depth + 1}
      aria-selected={selected}
      aria-expanded={item.isDir ? expanded : undefined}
      title={error ?? undefined}
      {...{ [ROW_PATH_ATTR]: item.path }}
      onClick={() => onActivate(item)}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu({ path: item.path, isDir: item.isDir, x: e.clientX, y: e.clientY });
      }}
      style={{ height: FILES_ROW_PX, paddingLeft: `${depth * INDENT_PX + BASE_LEFT_PX}px` }}
      className={`group flex cursor-pointer select-none items-center gap-1.5 pr-2.5 transition-colors ${
        selected ? "bg-[var(--bg-active)]" : enterRowId ? "bg-[var(--bg-hover)]" : "hover:bg-[var(--bg-hover)]"
      } ${
        dropping
          ? "bg-[var(--accent-cyan)]/15 ring-1 ring-inset ring-[var(--accent-cyan)]"
          : cursor
            ? "ring-1 ring-inset ring-[var(--accent-cyan)]/50"
            : ""
      } ${
        check === "none" ? "opacity-50" : ""
      }`}
    >
      {check && onCheck && (
        <label
          className="relative flex shrink-0 cursor-pointer items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <CheckboxBox state={check} />
          <input
            type="checkbox"
            checked={check === "all"}
            ref={(el) => {
              if (el) el.indeterminate = check === "some";
            }}
            onChange={() => onCheck(item, check !== "all")}
            aria-label={`Include ${name} in the commit`}
            className="sr-only"
          />
        </label>
      )}
      {!item.isDir ? (
        <FileTypeIcon name={name} />
      ) : (
        <span className="flex w-[26px] shrink-0 items-center justify-center">
          <TreeChevron open={expanded} />
        </span>
      )}
      <span className={`min-w-0 flex-1 truncate text-xs ${nameClass} ${viewed ? "opacity-60" : ""}`}>{name}</span>
      {loading && (
        <span className="shrink-0 text-[10px] text-[var(--text-muted)]" aria-label="Loading">
          …
        </span>
      )}
      {onDiscard && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDiscard(item);
          }}
          title={item.isDir ? "Discard all changes in this folder" : "Discard changes to this file"}
          aria-label="Discard changes"
          className={`shrink-0 rounded p-0.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--accent-red-text)] focus-visible:opacity-100 group-hover:opacity-100 [&>svg]:h-3 [&>svg]:w-3 ${
            enterLine > 0 ? "hidden group-hover:block" : ""
          }`}
        >
          <UndoIcon />
        </button>
      )}
      {enterRowId && (
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
          {enterHint()} {openLabel(enterLine)}
        </span>
      )}
      {viewed && (
        <span
          title="Viewed"
          aria-label="Viewed"
          className="flex shrink-0 text-[var(--text-secondary)] [&>svg]:h-3 [&>svg]:w-3"
        >
          <CheckIcon />
        </span>
      )}
      {status && (item.isDir ? <ChangeDot status={status} /> : <StatusMark status={status} />)}
      {dirty && <DirtyDot />}
    </div>
  );
});

function StatusMark({ status }: { status: string }) {
  const { letter, text } = decorationOf(status);
  return (
    <span
      className={`w-3 shrink-0 text-center text-[11px] font-semibold ${text}`}
      title={status}
      aria-label={status}
    >
      {letter}
    </span>
  );
}

function ChangeDot({ status }: { status: string }) {
  const { dot } = decorationOf(status);
  return (
    <span className="flex w-3 shrink-0 justify-center">
      <span
        className={`h-1.5 w-1.5 rounded-full ${dot}`}
        title="Contains changes"
        aria-label="Contains changes"
      />
    </span>
  );
}
