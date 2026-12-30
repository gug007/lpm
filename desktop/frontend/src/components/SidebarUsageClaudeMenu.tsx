import { projectPinned } from "../claudeProjectPool";
import type { ProjectClaudeAccounts } from "../hooks/useProjectClaudeAccounts";
import { pickClaudeAccount } from "../store/claudeAccountPick";
import { openClaudeAccountSettings } from "../store/claudeAccountPin";
import { SidebarUsageAccountMenu, type SidebarUsageMenuProps } from "./SidebarUsageAccountMenu";

interface SidebarUsageClaudeMenuProps extends SidebarUsageMenuProps {
  // The account the project's new sessions use on that machine.
  inUse: ProjectClaudeAccounts | null;
}

/** Right-click on a Claude account's usage row: pin the selected project's
 *  new sessions to that account, on the machine the project is on, and offer
 *  to move its selected Claude tab there too. */
export function SidebarUsageClaudeMenu({ inUse, ...menu }: SidebarUsageClaudeMenuProps) {
  return (
    <SidebarUsageAccountMenu
      {...menu}
      tool="claude"
      inUse={inUse?.current ?? null}
      isPinned={projectPinned}
      onSwitch={(name, id) => void pickClaudeAccount([name], { kind: "pin", id })}
      onManage={() => openClaudeAccountSettings(menu.host)}
    />
  );
}
