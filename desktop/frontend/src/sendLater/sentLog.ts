import type { AgentState } from "../agentStatus";

interface Sent {
  projectName: string;
  at: number;
  // Typed into a turn already under way, which says nothing about whether the
  // prompt was taken up.
  midTurn: boolean;
}

// The last prompt typed into each tab, until its agent is seen to take it up:
// from then on the agent's own state says when the next one can go in.
export function createSentLog() {
  const waiting = new Map<string, Sent>();
  return {
    sent(projectName: string, historyKey: string, at: number, agent: AgentState | undefined): void {
      waiting.set(historyKey, { projectName, at, midTurn: agent === "working" });
    },
    look(stateOf: (projectName: string, historyKey: string) => AgentState | undefined): void {
      for (const [historyKey, { projectName, midTurn }] of waiting) {
        if (midTurn) continue;
        const state = stateOf(projectName, historyKey);
        if (state === "working" || state === "needs-you") waiting.delete(historyKey);
      }
    },
    sentAt(historyKey: string): number | null {
      return waiting.get(historyKey)?.at ?? null;
    },
  };
}
