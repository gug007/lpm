import { agentName } from "../../agentHandoff";
import { useComposerStore } from "../../store/composer";
import { agentTargets, useTerminalTargets, type TerminalTargetInfo } from "../../store/terminalTargets";
import { mentionTargetOf } from "../files/mentionInAgent";

/** Who a pick goes to: the tab chosen for it while that's open, else the one a
 *  mention would go to. */
export function pickTargetOf(
  targets: readonly TerminalTargetInfo[],
  recent: string | undefined,
  chosen: string | null,
): TerminalTargetInfo | null {
  return targets.find((t) => t.id === chosen) ?? mentionTargetOf(targets, recent);
}

export function pickTarget(projectName: string, chosen: string | null): TerminalTargetInfo | null {
  return pickTargetOf(
    useTerminalTargets.getState().byProject[projectName] ?? [],
    useComposerStore.getState().recent[projectName],
    chosen,
  );
}

/** What the web page is told the pick goes to. Never the tab's own name: it can
 *  be a conversation's title, and any site could read it off the hint. */
export function pickHintName(target: TerminalTargetInfo | null): string | null {
  if (!target) return null;
  return target.agent && !target.ended ? agentName(target.agent) : "the terminal";
}

/** The open agents a pick can go to, with its target among them even when that
 *  is a plain terminal. */
export function pickChoices(
  targets: readonly TerminalTargetInfo[],
  target: TerminalTargetInfo | null,
): TerminalTargetInfo[] {
  const agents = agentTargets(targets);
  return target && !agents.some((t) => t.id === target.id) ? [target, ...agents] : agents;
}
