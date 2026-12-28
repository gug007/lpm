import { Columns2, Cpu, FolderSync, Globe, SlidersHorizontal } from "lucide-react";
import {
  BrainIcon,
  CheckSquareIcon,
  DetachIcon,
  FileIcon,
  HardDriveIcon,
  MoreHorizontalIcon,
  SparkleIcon,
} from "./icons";
import { ClaudeAccountSubmenu } from "./ClaudeAccountSubmenu";
import { CodexAccountSubmenu } from "./CodexAccountSubmenu";
import { BetaBadge } from "./ui/BetaBadge";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";
import type { ClaudeAccountMenu } from "../hooks/useClaudeAccountMenu";
import type { SideBySideMenuItem } from "../hooks/useSideBySideMenu";
import { chordLabel } from "../keys";
import { useAppStore } from "../store/app";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { openRowLayoutDialog } from "../store/rowLayoutDialog";
import { askSessionModel, familyOf, sessionsOf } from "../store/sessionModelQuestion";

export interface ProjectMoreSubmenuProps {
  projectName: string;
  // An SSH project (root lives on an SSH host).
  sshRemote: boolean;
  isDuplicate: boolean;
  isDetached: boolean;
  canSelect: boolean;
  removeDisabled: boolean;
  sideBySideItems: SideBySideMenuItem[];
  claude: ClaudeAccountMenu;
  // The project's own Codex account: an id, "" for the main login, or undefined
  // when it sets none, which picking null brings back.
  codexAccount?: string;
  parentCodexAccount?: string;
  onPickCodexAccount: (account: string | null) => void;
  onOpenAI: () => void;
  onOpenMemory: () => void;
  // Omitted for a project whose agents browse on another computer.
  onOpenSites?: () => void;
  // Omitted unless another connected computer holds the same project.
  onSyncIgnored?: () => void;
  onDetach: () => void;
  onAttach: () => void;
  onSelect: () => void;
  onRemoveFromDisk?: () => void;
  onClose: () => void;
}

export function ProjectMoreSubmenu({
  projectName,
  sshRemote,
  isDuplicate,
  isDetached,
  canSelect,
  removeDisabled,
  sideBySideItems,
  claude,
  codexAccount,
  parentCodexAccount,
  onPickCodexAccount,
  onOpenAI,
  onOpenMemory,
  onOpenSites,
  onSyncIgnored,
  onDetach,
  onAttach,
  onSelect,
  onRemoveFromDisk,
  onClose,
}: ProjectMoreSubmenuProps) {
  const family = familyOf(
    projectName,
    useAppStore((s) => s.projects),
  );
  const hasClaudeSessions = useProjectClaudeTabs((s) => sessionsOf(family, s.byProject).length > 0);
  const close = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <ContextMenuSubmenu label="More" icon={<MoreHorizontalIcon />}>
      {sideBySideItems.map((item) => (
        <ContextMenuItem
          key={item.label}
          label={item.label}
          icon={<Columns2 size={14} />}
          onClick={close(item.onClick)}
        />
      ))}
      <ContextMenuItem
        label={isDetached ? "Attach to main window" : "Detach to new window"}
        icon={<DetachIcon />}
        onClick={close(isDetached ? onAttach : onDetach)}
      />
      <ContextMenuItem
        label="Customize Rows…"
        icon={<SlidersHorizontal size={14} />}
        onClick={close(openRowLayoutDialog)}
      />
      <ContextMenuSeparator />
      {!sshRemote && <ClaudeAccountSubmenu {...claude.items} onClose={onClose} />}
      {!sshRemote && (
        <CodexAccountSubmenu
          projectName={projectName}
          own={codexAccount}
          isCopy={isDuplicate}
          parent={parentCodexAccount}
          onPick={onPickCodexAccount}
          onManage={claude.items.onManage}
          onClose={onClose}
        />
      )}
      {hasClaudeSessions && (
        <ContextMenuItem
          label="Model & Level…"
          icon={<Cpu size={14} />}
          onClick={close(() => askSessionModel(family))}
        />
      )}
      {onOpenSites && (
        <ContextMenuItem label="Browser & Sign-ins" icon={<Globe size={14} />} trailing={<BetaBadge />} onClick={close(onOpenSites)} />
      )}
      <ContextMenuSubmenu label="Project files" icon={<FileIcon size={14} />}>
        <ContextMenuItem label="AI Instructions" icon={<SparkleIcon />} onClick={close(onOpenAI)} />
        {!sshRemote && (
          <ContextMenuItem label="Memory" icon={<BrainIcon />} shortcut={chordLabel({ key: "m", meta: true, shift: true })} onClick={close(onOpenMemory)} />
        )}
      </ContextMenuSubmenu>
      {(onSyncIgnored || canSelect) && <ContextMenuSeparator />}
      {onSyncIgnored && (
        <ContextMenuItem label="Sync Ignored Files…" icon={<FolderSync size={14} />} onClick={close(onSyncIgnored)} />
      )}
      {canSelect && <ContextMenuItem label="Select" icon={<CheckSquareIcon />} onClick={close(onSelect)} />}
      {onRemoveFromDisk && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem
            destructive
            label="Remove from disk"
            icon={<HardDriveIcon />}
            onClick={close(onRemoveFromDisk)}
            disabled={removeDisabled}
          />
        </>
      )}
    </ContextMenuSubmenu>
  );
}
