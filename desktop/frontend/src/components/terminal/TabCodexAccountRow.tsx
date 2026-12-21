import { useKnownCodexAccountsOf } from "../../hooks/useCodexAccountsOf";
import { codexAccountLabel } from "../../store/codexAccounts";
import { useTerminalCodexAccount } from "../../store/terminalCodexAccounts";
import { TabAccountRow } from "./TabAccountRow";

/** The tab card's "Account" row for a Codex tab. Left out while the main login
 *  is the only one. */
export function TabCodexAccountRow({ projectName, terminalId }: { projectName: string; terminalId: string }) {
  const machine = useKnownCodexAccountsOf(projectName);
  const account = useTerminalCodexAccount(terminalId);
  if (!machine || machine.accounts.length === 0 || !account) return null;
  return (
    <TabAccountRow label={codexAccountLabel(account, machine.accounts)} email={machine.statuses[account]?.email} />
  );
}
