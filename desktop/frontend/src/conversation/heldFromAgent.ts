import { heldFromShell, type AgentTarget } from "../agentAway";
import { providerMeta } from "../agentStatus";
import { terminalTarget } from "../store/terminalTargets";
import { heldFromPanel } from "./heldFromPanel";

/** Keeps a prompt for a tab's agent out of its shell, and out of a panel the
 *  agent has open. True when it was held back. */
export function heldFromAgent({ provider, ...tab }: Omit<AgentTarget, "agent"> & { provider: string }): boolean {
  return (
    heldFromShell({ ...tab, agent: providerMeta(provider).short }) ||
    heldFromPanel(tab.terminalId, provider)
  );
}

/** The same for a prompt sent to a tab from somewhere else. A tab that never ran
 *  an agent is a terminal the prompt is meant for. */
export function heldFromTab(projectName: string, terminalId: string): boolean {
  const provider = terminalTarget(terminalId)?.agent;
  return !!provider && heldFromAgent({ projectName, terminalId, provider, launchCmd: undefined, elsewhere: true });
}
