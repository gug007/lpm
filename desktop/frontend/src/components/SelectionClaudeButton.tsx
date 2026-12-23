import { useClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import type { ClaudeAccountMenu } from "../hooks/useClaudeAccountMenu";
import { UserIcon } from "./icons";

interface SelectionClaudeButtonProps {
  claude: ClaudeAccountMenu;
  busy: boolean;
  className: string;
  onOpen: (button: HTMLElement) => void;
}

/** The selection bar's "Claude account", shown once there is a second account
 *  to choose. */
export function SelectionClaudeButton({ claude, busy, className, onOpen }: SelectionClaudeButtonProps) {
  const machine = useClaudeAccountsOf(claude.items.projectName);
  if (!machine || machine.accounts.length === 0) return null;
  return (
    <button
      type="button"
      onClick={(e) => onOpen(e.currentTarget)}
      disabled={claude.empty || busy}
      className={className}
    >
      <UserIcon />
      <span className="truncate">Claude account</span>
    </button>
  );
}
