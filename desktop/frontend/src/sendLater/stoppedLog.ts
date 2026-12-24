import type { PaneAgentStatus } from "../hooks/usePaneStatus";

interface Stop {
  projectName: string;
  at: number;
}

type AgentOf = (projectName: string, historyKey: string) => PaneAgentStatus | null | undefined;

const endedAt = (agent: PaneAgentStatus) => agent.until ?? agent.since ?? 0;

// The tabs whose agent stopped on a problem while prompts waited for it. A
// glance at a tab clears its "Problem" mark, which mustn't pass for the turn
// having ended well: the problem counts until the agent is at work again.
export function createStoppedLog() {
  const stops = new Map<string, Stop>();
  return {
    note(projectName: string, historyKey: string, agent: PaneAgentStatus | null): void {
      if (agent?.state === "error") stops.set(historyKey, { projectName, at: endedAt(agent) });
    },
    look(agentOf: AgentOf): void {
      for (const [historyKey, { projectName, at }] of stops) {
        const agent = agentOf(projectName, historyKey);
        if (!agent || agent.state === "error") continue;
        if (agent.state !== "done" || endedAt(agent) > at) stops.delete(historyKey);
      }
    },
    // One from before a prompt was queued doesn't count: the turn it waits for
    // is one still to come.
    stoppedSince(historyKey: string, queuedAt: number): boolean {
      const stop = stops.get(historyKey);
      return stop !== undefined && stop.at > queuedAt;
    },
  };
}
