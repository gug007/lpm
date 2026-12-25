import type { PaneAgentStatus } from "../hooks/usePaneStatus";

// Agents clear their status when a turn is cut short and say Done when it ends
// by itself, so a turn that ends with nothing to say after a stop key was
// stopped. One that was silent this long past the key ended some other way.
export const STOP_LANDS_MS = 150_000;

interface Press {
  projectName: string;
  at: number;
}

export type StopVerdict = "waiting" | "stopped" | "went-on";

export function stopVerdict(pressedAt: number, agent: PaneAgentStatus | null | undefined, now: number): StopVerdict {
  if (!agent) return now - pressedAt <= STOP_LANDS_MS ? "stopped" : "went-on";
  if (agent.state !== "working") return "went-on";
  // Already on another turn: the one the key reached is over.
  return agent.since !== null && agent.since > pressedAt ? "stopped" : "waiting";
}

// The tabs whose agent was sent a stop key while it worked, until it is seen
// whether the turn ended there.
export function createStopKeys() {
  const presses = new Map<string, Press>();
  return {
    press(projectName: string, historyKey: string, at: number): void {
      presses.set(historyKey, { projectName, at });
    },
    // The tabs whose turn a key has ended since the last look, each said once.
    stopped(
      agentOf: (projectName: string, historyKey: string) => PaneAgentStatus | null | undefined,
      now: number,
    ): string[] {
      const ended: string[] = [];
      for (const [historyKey, { projectName, at }] of presses) {
        const verdict = stopVerdict(at, agentOf(projectName, historyKey), now);
        if (verdict === "waiting") continue;
        presses.delete(historyKey);
        if (verdict === "stopped") ended.push(historyKey);
      }
      return ended;
    },
  };
}
