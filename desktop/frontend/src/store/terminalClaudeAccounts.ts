import { TerminalClaudeAccount } from "../../bridge/commands";
import { terminalAccounts } from "./terminalAccounts";

export const { useStore: useTerminalClaudeAccounts, useAccount: useTerminalClaudeAccount } = terminalAccounts((id) =>
  TerminalClaudeAccount(id),
);
