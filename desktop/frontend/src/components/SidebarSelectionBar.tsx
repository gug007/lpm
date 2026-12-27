import { useState } from "react";
import { Archive, Columns2 } from "lucide-react";
import type { ClaudeAccountMenu } from "../hooks/useClaudeAccountMenu";
import { MAX_SIDE_BY_SIDE } from "../sideBySide";
import type { ProjectGroup } from "../types";
import { ClaudeAccountMenuItems } from "./ClaudeAccountMenuItems";
import { FolderIcon, TrashIcon } from "./icons";
import { MoveToFolderItems } from "./MoveToFolderItems";
import { SelectionClaudeButton } from "./SelectionClaudeButton";
import { ContextMenuShell } from "./ui/ContextMenuShell";
import { Kbd } from "./ui/Kbd";

interface SidebarSelectionBarProps {
  count: number;
  width: number;
  // Absent unless the selection fits side by side.
  onSideBySide?: () => void;
  // Null when the selection's machine doesn't share its folders.
  folders: {
    groups: ProjectGroup[];
    anyInGroup: boolean;
    onMoveToGroup: (groupId: string | null) => void;
    onCreateGroupWith: () => void;
  } | null;
  claude: ClaudeAccountMenu;
  // Absent while one of them can't be archived (it's being copied).
  onArchive?: () => void;
  // "Delete" when folders go from disk, else "Remove".
  removeVerb: "Delete" | "Remove";
  onRemove: () => void;
  onDone: () => void;
  // The sidebar leaves select mode on Escape only while no menu is open.
  onMenuOpenChange: (open: boolean) => void;
}

const BUTTON =
  "flex h-7 min-w-0 items-center justify-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)] disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:h-3.5 [&_svg]:w-3.5 [&_svg]:shrink-0";

// Select mode's actions, under the list instead of only in a right-click menu.
export function SidebarSelectionBar({
  count,
  width,
  onSideBySide,
  folders,
  claude,
  onArchive,
  removeVerb,
  onRemove,
  onDone,
  onMenuOpenChange,
}: SidebarSelectionBarProps) {
  const [menu, setMenu] = useState<{ kind: "folder" | "claude"; button: HTMLElement } | null>(null);
  const showMenu = (next: typeof menu) => {
    setMenu(next);
    onMenuOpenChange(next !== null);
  };
  const toggleMenu = (kind: "folder" | "claude", button: HTMLElement) =>
    showMenu(menu?.kind === kind ? null : { kind, button });
  const none = count === 0;

  return (
    <div className="px-2 pb-2" style={{ minWidth: width }}>
      <div className="flex flex-col gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] p-2 shadow-lg">
        <div className="flex items-center justify-between px-0.5 text-[11px] text-[var(--text-secondary)]">
          <span>
            <span className="font-semibold text-[var(--text-primary)]">{count}</span> selected
          </span>
          <button
            type="button"
            onClick={onDone}
            className="flex items-center gap-1.5 rounded px-1 font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            Done <Kbd>esc</Kbd>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onSideBySide}
            disabled={!onSideBySide}
            title={onSideBySide ? undefined : `Pick 2 to ${MAX_SIDE_BY_SIDE} projects`}
            className={`${BUTTON} text-[var(--text-primary)]`}
          >
            <Columns2 />
            <span className="truncate">Side by side</span>
          </button>
          <button
            type="button"
            onClick={(e) => toggleMenu("folder", e.currentTarget)}
            disabled={!folders || none}
            className={`${BUTTON} text-[var(--text-primary)]`}
          >
            <FolderIcon />
            <span className="truncate">To folder</span>
          </button>
        </div>
        <SelectionClaudeButton
          claude={claude}
          className={`${BUTTON} text-[var(--text-primary)]`}
          onOpen={(button) => toggleMenu("claude", button)}
        />
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onArchive}
            disabled={none || !onArchive}
            className={`${BUTTON} text-[var(--text-primary)]`}
          >
            <Archive />
            <span className="truncate">Archive {count}…</span>
          </button>
          <button
            type="button"
            onClick={onRemove}
            disabled={none}
            className={`${BUTTON} text-[var(--accent-red-text)]`}
          >
            <TrashIcon />
            <span className="truncate">
              {removeVerb} {count}…
            </span>
          </button>
        </div>
      </div>
      {menu?.kind === "folder" && folders && (
        <ContextMenuShell anchor={menu.button} minWidth={180} onClose={() => showMenu(null)}>
          <MoveToFolderItems
            groups={folders.groups}
            showRemove={folders.anyInGroup}
            onMoveToGroup={folders.onMoveToGroup}
            onCreateGroupWith={folders.onCreateGroupWith}
            onClose={() => showMenu(null)}
          />
        </ContextMenuShell>
      )}
      {menu?.kind === "claude" && (
        <ContextMenuShell anchor={menu.button} side="top" onClose={() => showMenu(null)}>
          <ClaudeAccountMenuItems {...claude.items} onClose={() => showMenu(null)} />
        </ContextMenuShell>
      )}
    </div>
  );
}
