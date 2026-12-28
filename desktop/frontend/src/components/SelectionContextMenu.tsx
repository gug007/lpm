import { Archive, Columns2, Cpu } from "lucide-react";
import { TrashIcon, XIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuShell } from "./ui/ContextMenuShell";
import { ClaudeAccountSubmenu } from "./ClaudeAccountSubmenu";
import { MoveToFolderSubmenu } from "./MoveToFolderSubmenu";
import type { ClaudeAccountMenu } from "../hooks/useClaudeAccountMenu";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { askSessionModel, sessionsOf } from "../store/sessionModelQuestion";
import type { ProjectGroup } from "../types";

interface SelectionContextMenuProps {
  x: number;
  y: number;
  // The selected projects.
  projectNames: string[];
  // Null when the selection's machine doesn't share its folders.
  groups: ProjectGroup[] | null;
  anyInGroup: boolean;
  claude: ClaudeAccountMenu;
  onOpenSideBySide?: () => void;
  // Absent while one of them can't be archived (it's being copied).
  onArchive?: () => void;
  // "Delete" when folders go from disk, else "Remove".
  removeVerb: "Delete" | "Remove";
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
  projectNames,
  groups,
  anyInGroup,
  claude,
  onOpenSideBySide,
  onArchive,
  removeVerb,
  onDelete,
  deleteShortcut,
  onMoveToGroup,
  onCreateGroupWith,
  onCancel,
  onClose,
}: SelectionContextMenuProps) {
  const count = projectNames.length;
  const hasClaudeSessions = useProjectClaudeTabs((s) => sessionsOf(projectNames, s.byProject).length > 0);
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
          disabled={count === 0}
          onMoveToGroup={onMoveToGroup}
          onCreateGroupWith={onCreateGroupWith}
          onClose={onClose}
        />
      )}
      <ClaudeAccountSubmenu {...claude.items} disabled={claude.empty} onClose={onClose} />
      {hasClaudeSessions && (
        <ContextMenuItem
          label="Model & Level…"
          icon={<Cpu size={14} />}
          onClick={close(() => askSessionModel(projectNames))}
        />
      )}
      <ContextMenuSeparator />
      <ContextMenuItem
        label={`Archive ${count} selected`}
        icon={<Archive size={14} />}
        onClick={close(() => onArchive?.())}
        disabled={count === 0 || !onArchive}
      />
      <ContextMenuItem
        destructive
        label={`${removeVerb} ${count} selected`}
        icon={<TrashIcon />}
        shortcut={deleteShortcut}
        onClick={close(onDelete)}
        disabled={count === 0}
      />
      <ContextMenuItem label="Cancel" icon={<XIcon />} onClick={close(onCancel)} />
    </ContextMenuShell>
  );
}
