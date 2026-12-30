import { ACCOUNT_TOOLS, type AccountTool } from "../accountTools";
import { MAIN_LOGIN } from "../claudePoolText";
import type { AgentLimitsMap } from "../hooks/useAgentLimits";
import { useNow } from "../hooks/useNow";
import { accountMeters } from "../sidebarUsage";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { SettingsIcon, StatsIcon, UserIcon } from "./icons";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuShell } from "./ui/ContextMenuShell";
import { MenuCheck } from "./ui/MenuCheck";

/** Which row was right-clicked and where, whatever its tool. */
export interface SidebarUsageMenuProps {
  // The account's limits key; "default" is the main login.
  account: string;
  label: string;
  // The machine the selected project is on (null for this Mac), and its
  // accounts' limits.
  host: string | null;
  limits: AgentLimitsMap;
  x: number;
  y: number;
  onOpenUsage: () => void;
  onClose: () => void;
}

interface SidebarUsageAccountMenuProps extends SidebarUsageMenuProps {
  tool: AccountTool;
  // The account the new sessions of the project on screen use on that machine.
  inUse: string | null;
  // Whether that is because the project itself is set to it.
  isPinned: (project: ProjectInfo, projects: ProjectInfo[]) => boolean;
  // `choice`: the account as a project keeps it, "" for the main login.
  onSwitch: (projectName: string, choice: string) => void;
  onManage: () => void;
}

/** Right-click on an account's usage row: how much is gone, switching the
 *  project on screen to it, and where its accounts are kept. */
export function SidebarUsageAccountMenu({
  tool,
  account,
  label,
  limits,
  inUse,
  isPinned,
  x,
  y,
  onSwitch,
  onManage,
  onOpenUsage,
  onClose,
}: SidebarUsageAccountMenuProps) {
  const selected = useAppStore((s) => s.selected);
  const projects = useAppStore((s) => s.projects);
  const project = projects.find((p) => p.name === selected && !p.isRemote);
  const usedHere = inUse === account;
  const now = useNow(true, 60_000);
  const used = accountMeters(limits, account, now, tool)
    .map((m) => `${m.label} ${m.percentText}`)
    .join(" · ");

  const then = (fn: () => void) => () => {
    onClose();
    fn();
  };

  return (
    <ContextMenuShell x={x} y={y} onClose={onClose} minWidth={200}>
      <div className="flex flex-col gap-0.5 px-3 pb-1.5 pt-1">
        <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">{label}</span>
        {used && <span className="text-[10px] tabular-nums text-[var(--text-muted)]">{used} used</span>}
      </div>
      <ContextMenuSeparator />
      <ContextMenuItem
        label={`Switch to ${label}`}
        description={
          project ? `New sessions in ${displayNameForProjectName(project.name, projects)}` : "Select a local project first"
        }
        icon={<UserIcon />}
        trailing={<MenuCheck on={usedHere} />}
        disabled={!project || (usedHere && isPinned(project, projects))}
        onClick={then(() => project && onSwitch(project.name, account === MAIN_LOGIN ? "" : account))}
      />
      <ContextMenuSeparator />
      <ContextMenuItem label="Open usage" icon={<StatsIcon />} onClick={then(onOpenUsage)} />
      <ContextMenuItem label={`${ACCOUNT_TOOLS[tool].name} accounts…`} icon={<SettingsIcon />} onClick={then(onManage)} />
    </ContextMenuShell>
  );
}
