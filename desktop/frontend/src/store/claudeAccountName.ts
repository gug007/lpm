import { accountLabel } from "../claudePoolText";
import type { MachineClaudeAccounts } from "../peer/hostClaude";
import { peerSlugOf } from "../peer/markers";
import { useAccountsStore } from "./accounts";
import { useClaudePoolStore, type ClaudePool } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";
import { getSettings } from "./settings";

/** The Claude accounts of a paired machine by its slug, or this computer's, as
 *  last read. */
export function claudeMachine(host: string | null): Omit<MachineClaudeAccounts, "usage"> | undefined {
  if (host) return useMachineClaudeStore.getState().machines[host];
  const { accounts, statuses } = useAccountsStore.getState();
  return { accounts, statuses, pool: useClaudePoolStore.getState().pool, askOrg: getSettings().askOrgAccount };
}

/** Where switching stands on the machine the project is on, as last read from it. */
export function claudePoolOf(projectName: string): ClaudePool | null {
  return claudeMachine(peerSlugOf(projectName))?.pool ?? null;
}

/** What Claude account `id` is called there. */
export function claudeAccountName(projectName: string, id: string): string {
  const machine = claudeMachine(peerSlugOf(projectName));
  return accountLabel(id, machine?.pool ?? null, machine?.accounts ?? []);
}
