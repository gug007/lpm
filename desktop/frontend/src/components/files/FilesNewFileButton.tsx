import { useStore } from "zustand";
import { basename } from "../../path";
import { PlusIcon } from "../icons";
import { Tooltip } from "../ui/Tooltip";
import type { TreeCursorStore } from "./treeCursor";
import { folderFor } from "./treeEdits";
import type { TreeRow } from "./treeModel";

interface FilesNewFileButtonProps {
  // Why nothing can be made here; null when it can.
  blocked: string | null;
  cursorStore: TreeCursorStore;
  // The project's rows on show.
  rows: readonly TreeRow[];
  onCreate: (folder: string) => void;
}

// Marks the button for the tree, whose ring stays up while the focus is here:
// it shows which folder the file will go in.
export const NEW_FILE_ATTR = "data-files-new";

// A new file goes in the folder with the ring around it, or beside the file
// that has it; with no ring, beside the open file.
export function FilesNewFileButton({ blocked, cursorStore, rows, onCreate }: FilesNewFileButtonProps) {
  const folder = useStore(cursorStore, ({ listFocused, cursorPath, selectedPath }) => {
    const ring = listFocused ? rows.find((r) => r.path === cursorPath) : undefined;
    return folderFor(ring ?? (selectedPath ? { path: selectedPath, isDir: false } : null));
  });
  const label = folder ? `New file in ${basename(folder)}` : "New file";
  return (
    <Tooltip content={blocked ?? label} side="bottom">
      <button
        {...{ [NEW_FILE_ATTR]: "" }}
        type="button"
        // A press would take the focus from the tree, and its ring with it.
        onMouseDown={(e) => e.preventDefault()}
        onBlur={() => cursorStore.setState({ listFocused: false })}
        onClick={() => onCreate(folder)}
        disabled={blocked !== null}
        aria-label={label}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40 disabled:hover:bg-transparent [&>svg]:h-3.5 [&>svg]:w-3.5"
      >
        <PlusIcon />
      </button>
    </Tooltip>
  );
}
