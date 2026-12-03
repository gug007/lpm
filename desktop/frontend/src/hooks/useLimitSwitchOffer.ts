import { MAIN_LOGIN, accountLabel } from "../claudePoolText";
import { limitSwitchOffer, type AccountOffer } from "../limitSwitchOffer";
import { peerSlugOf } from "../peer/markers";
import { useTerminalClaudeAccount } from "../store/terminalClaudeAccounts";
import { useAgentLimits } from "./useAgentLimits";
import { useClaudeAccountsOf } from "./useClaudeAccountsOf";
import { useLimitStop } from "./useLimitStop";
import { useNow } from "./useNow";

// The account a Claude tab that stopped at its plan's limit can continue on,
// from the accounts of the machine it runs on and their latest readings.
export function useLimitSwitchOffer(projectName: string, terminalId: string): AccountOffer | null {
  const { stop } = useLimitStop(projectName, terminalId);
  const machine = useClaudeAccountsOf(projectName);
  const current = useTerminalClaudeAccount(terminalId);
  const { limits } = useAgentLimits(peerSlugOf(projectName));
  const now = useNow(true, 60000);
  if (!machine) return null;
  const { accounts, statuses, pool } = machine;
  return limitSwitchOffer({
    stop,
    ids: [MAIN_LOGIN, ...accounts.map((a) => a.id)],
    current,
    signedIn: (id) => statuses[id]?.signedIn !== false,
    label: (id) => accountLabel(id, pool, accounts),
    limits,
    now,
  });
}
