import { heldFromShell, type AgentTarget } from "../agentAway";
import { providerMeta } from "../agentStatus";
import { heldFromPanel } from "./heldFromPanel";

/** Keeps a prompt for a tab's agent out of its shell, and out of a panel Claude
 *  has open. True when it was held back. */
export function heldFromAgent({ provider, ...tab }: Omit<AgentTarget, "agent"> & { provider: string }): boolean {
  return (
    heldFromShell({ ...tab, agent: providerMeta(provider).short }) ||
    (provider === "claude" && heldFromPanel(tab.terminalId))
  );
}
