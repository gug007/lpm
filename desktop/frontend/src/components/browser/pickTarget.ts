import { agentName, shortAgent } from "../../agentHandoff";
import type { LaunchpadOption } from "../../launchpadAgentActions";
import { agentTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { mentionTargetOf } from "../files/mentionInAgent";

/** Where a pick can go: an open tab, or with none open an agent it starts. */
export interface PickDestination {
  id: string;
  label: string;
  emoji?: string;
  agent?: string;
  /** What its button says it goes to. */
  to: string;
  /** What the web page is told. Never the tab's own name: it can be a
   *  conversation's title, and any site could read it off the hint. */
  hint: string;
  tab?: TerminalTargetInfo;
  start?: LaunchpadOption;
}

/** Who a pick goes to: the tab chosen for it while that's open, else the one a
 *  mention would go to. */
export function pickTargetOf(
  targets: readonly TerminalTargetInfo[],
  recent: string | undefined,
  chosen: string | null,
): TerminalTargetInfo | null {
  return targets.find((t) => t.id === chosen) ?? mentionTargetOf(targets, recent);
}

const tabDestination = (tab: TerminalTargetInfo): PickDestination => ({
  id: tab.id,
  label: tab.label,
  emoji: tab.emoji,
  agent: tab.agent,
  to: tab.label || "the agent",
  hint: tab.agent && !tab.ended ? agentName(tab.agent) : "the terminal",
  tab,
});

const startDestination = (start: LaunchpadOption): PickDestination => ({
  id: `start:${start.id}`,
  label: start.label,
  emoji: start.emoji,
  agent: start.agent,
  to: `a new ${start.label} tab`,
  hint: `a new ${shortAgent(start.agent)} tab`,
  start,
});

/** Where a pick goes and could go instead: the open agents, with its target
 *  among them even when that is a plain terminal. With no tab open, the agents
 *  in `starts`, the first one its target. */
export function pickDestinations(
  targets: readonly TerminalTargetInfo[],
  recent: string | undefined,
  chosen: string | null,
  starts: readonly LaunchpadOption[],
): { target: PickDestination | null; choices: PickDestination[] } {
  const tab = pickTargetOf(targets, recent, chosen);
  if (!tab) {
    const choices = starts.map(startDestination);
    return { target: choices.find((c) => c.id === chosen) ?? choices[0] ?? null, choices };
  }
  const agents = agentTargets(targets);
  const tabs = agents.some((t) => t.id === tab.id) ? agents : [tab, ...agents];
  return { target: tabDestination(tab), choices: tabs.map(tabDestination) };
}

export interface OpenAgent extends TerminalTargetInfo {
  /** Its agent, as a sentence names it. */
  name: string;
  /** Whether its tab goes by a name of its own. */
  titled: boolean;
}

/** The open agent a pick would go to, or while that's a plain terminal the
 *  project's first one. */
export function openAgentOf(targets: readonly TerminalTargetInfo[], recent: string | undefined): OpenAgent | null {
  const agents = agentTargets(targets);
  const tab = agents.find((t) => t.id === pickTargetOf(targets, recent, null)?.id) ?? agents[0];
  if (!tab?.agent) return null;
  const name = shortAgent(tab.agent);
  return { ...tab, name, titled: !!tab.label && tab.label !== name && tab.label !== agentName(tab.agent) };
}
