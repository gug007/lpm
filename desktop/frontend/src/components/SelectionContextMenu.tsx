import { Columns2 } from "lucide-react";
import { TrashIcon, XIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuShell } from "./ui/ContextMenuShell";
import { ClaudeAccountSubmenu } from "./ClaudeAccountSubmenu";
import { MoveToFolderSubmenu } from "./MoveToFolderSubmenu";
import type { ClaudeAccountMenu } from "../hooks/useClaudeAccountMenu";
import type { ProjectGroup } from "../types";

interface SelectionContextMenuProps {
  x: number;
  y: number;
  count: number;
  busy: boolean;
  // Null when the selection's machine doesn't share its folders.
  groups: ProjectGroup[] | null;
  anyInGroup: boolean;
  claude: ClaudeAccountMenu;
  onOpenSideBySide?: () => void;
  onDelete: () => void;
  deleteShortcut?: string;
  onMoveToGroup: (groupId: string | null) => void;
  onCreateGroupWith: () => void;
  onCancel: () => void;
  onClose: () => void;
}

export function SelectionContextMenu({
  x,
  y,
  count,
  busy,
  groups,
  anyInGroup,
  claude,
  onOpenSideBySide,
  onDelete,
  deleteShortcut,
  onMoveToGroup,
  onCreateGroupWith,
  onCancel,
  onClose,
}: SelectionContextMenuProps) {
  const close = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <ContextMenuShell x={x} y={y} minWidth={180} onClose={onClose}>
      <div className="px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
        {count} selected
      </div>
      {onOpenSideBySide && (
        <ContextMenuItem
          label={`Open ${count} side by side`}
          icon={<Columns2 size={14} />}
          onClick={close(onOpenSideBySide)}
        />
      )}
      {groups && (
        <MoveToFolderSubmenu
          groups={groups}
          showRemove={anyInGroup}
          disabled={count === 0 || busy}
          onMoveToGroup={onMoveToGroup}
          onCreateGroupWith={onCreateGroupWith}
          onClose={onClose}
        />
      )}
      <ClaudeAccountSubmenu {...claude.items} disabled={claude.empty || busy} onClose={onClose} />
      <ContextMenuSeparator />
      <ContextMenuItem
        destructive
        label={`Delete ${count} selected`}
        icon={<TrashIcon />}
        shortcut={deleteShortcut}
        onClick={close(onDelete)}
        disabled={count === 0 || busy}
      />
      <ContextMenuItem label="Cancel" icon={<XIcon />} onClick={close(onCancel)} />
    </ContextMenuShell>
  );
}
