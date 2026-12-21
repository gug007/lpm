import { accountLabel } from "../../claudePoolText";
import { useKnownClaudeAccountsOf } from "../../hooks/useClaudeAccountsOf";
import { useTerminalClaudeAccount } from "../../store/terminalClaudeAccounts";
import { TabAccountRow } from "./TabAccountRow";

/** The tab card's "Account" row: the Claude login the tab's sessions run as. */
export function TabClaudeAccountRow({ projectName, terminalId }: { projectName: string; terminalId: string }) {
  const machine = useKnownClaudeAccountsOf(projectName);
  const account = useTerminalClaudeAccount(terminalId);
  if (!machine || !account) return null;
  return (
    <TabAccountRow
      label={accountLabel(account, machine.pool, machine.accounts)}
      email={machine.statuses[account]?.email}
    />
  );
}
