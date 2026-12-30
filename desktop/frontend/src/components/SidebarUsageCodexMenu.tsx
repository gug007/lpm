import { openClaudeAccountSettings } from "../store/claudeAccountPin";
import { pickCodexAccount } from "../store/codexAccountPick";
import { revealSettingsRow } from "./settings/revealSettingsRow";
import { SidebarUsageAccountMenu, type SidebarUsageMenuProps } from "./SidebarUsageAccountMenu";

interface SidebarUsageCodexMenuProps extends SidebarUsageMenuProps {
  // The account the project's new sessions use on that machine.
  inUse: string | null;
}

/** Right-click on a Codex account's usage row: run the selected project's new
 *  sessions on that account. */
export function SidebarUsageCodexMenu({ inUse, ...menu }: SidebarUsageCodexMenuProps) {
  return (
    <SidebarUsageAccountMenu
      {...menu}
      tool="codex"
      inUse={inUse}
      // A copy that only follows its parent can still be given the account itself.
      isPinned={(project) => project.codexAccount !== undefined || !project.parentName}
      onSwitch={(name, id) => void pickCodexAccount(name, id)}
      onManage={() => {
        openClaudeAccountSettings(menu.host);
        revealSettingsRow("ai.codexAccounts");
      }}
    />
  );
}
