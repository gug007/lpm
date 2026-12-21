import { TerminalCodexAccount } from "../../bridge/commands";
import { terminalAccounts } from "./terminalAccounts";

export const { useAccount: useTerminalCodexAccount } = terminalAccounts((id) => TerminalCodexAccount(id));
