import { isMidTurn, restartAgents, runningAgents, type RunningAgent } from "../../agentRestarts";
import type { McpAgent, McpGroup, McpServerRow } from "../../mcpServers";
import { toast } from "../../notifications/toast";
import type { ToastAction } from "../../notifications/types";
import { restartOffer } from "./mcpText";

// Which running agents a change to a server reaches, and the message that says
// what changed, with the button that restarts them so they pick it up.

// Long enough to read what the message says and reach its buttons.
const WITH_BUTTONS_MS = 10_000;

/** Those that read the switch flipped: `agent`'s own, which covers every project,
 *  or the row's. */
export function switchReaches(project: string, row: McpServerRow, agent?: McpAgent): RunningAgent[] {
  if (agent) return runningAgents(project, [agent], true);
  const switched = row.everywhere ? row.agents : row.agents.filter((a) => !a.everywhere);
  return runningAgents(project, switched.map((a) => a.agent), row.everywhere);
}

export function serverReaches(project: string, agents: readonly McpAgent[], groups: readonly McpGroup[]): RunningAgent[] {
  return runningAgents(project, agents, groups.includes("global"));
}

/** Says `title`, and when agents run that the change reaches, offers to restart
 *  them. `uses` is whether they have the server afterwards. */
export function sayChanged(
  title: string,
  agents: RunningAgent[],
  uses: boolean,
  more: { description?: string; actions?: ToastAction[] } = {},
): void {
  const offer = restartOffer(agents.map((a) => ({ agent: a.agent as McpAgent, midTurn: isMidTurn(a) })), uses);
  const actions = [...(offer ? [{ label: offer.label, onClick: () => restartAgents(agents) }] : []), ...(more.actions ?? [])];
  toast.success(title, {
    description: [more.description, offer?.text].filter(Boolean).join(" ") || undefined,
    ...(actions.length > 0 && { actions, actionBelow: true, duration: WITH_BUTTONS_MS }),
  });
}
