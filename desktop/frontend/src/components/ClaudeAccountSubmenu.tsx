import { useClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { ClaudeAccountMenuItems, type ClaudeAccountMenuItemsProps } from "./ClaudeAccountMenuItems";
import { UserIcon } from "./icons";
import { ContextMenuSubmenu } from "./ui/ContextMenuSubmenu";

interface ClaudeAccountSubmenuProps extends ClaudeAccountMenuItemsProps {
  disabled?: boolean;
}

/** "Claude account ▸", shown once there is a second account to choose. */
export function ClaudeAccountSubmenu({ disabled, ...items }: ClaudeAccountSubmenuProps) {
  const machine = useClaudeAccountsOf(items.projectName);
  if (!machine || machine.accounts.length === 0) return null;
  return (
    <ContextMenuSubmenu label="Claude account" icon={<UserIcon />} disabled={disabled}>
      <ClaudeAccountMenuItems {...items} />
    </ContextMenuSubmenu>
  );
}
