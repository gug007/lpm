import { waitingStep } from "./ask";
import { startsTurn, turnStats } from "./teammates";
import type { ConversationItem } from "./types";

export interface WorkingActivity {
  verb: string;
  subject?: string;
  code?: boolean;
  /** It's running a command, whose row counts its own time. */
  command?: true;
}

/** What the agent is at in its live turn, for the line under its newest entry:
 *  thinking while that entry is a thought, else its newest call still running
 *  ("Running npm test"). Null when neither says, so the line reads "Working". */
export function workingActivity(items: ConversationItem[]): WorkingActivity | null {
  const newest = items[items.length - 1];
  if (newest?.kind === "tool" && newest.what === "think") return { verb: "Thinking" };
  const step = waitingStep(items);
  if (!step) return null;
  if (step.what === "think") return { verb: "Thinking" };
  if (step.agent) return waitingOnAgents(items, step.subject);
  return { verb: step.verb, subject: step.subject, code: step.code, ...(step.what === "run" && { command: true }) };
}

// Claude only waits while its agents work: "Waiting on 3 agents", or on the one.
function waitingOnAgents(items: ConversationItem[], subject?: string): WorkingActivity {
  let n = 0;
  for (let i = items.length - 1; i >= 0 && !startsTurn(items[i]); i--) {
    const item = items[i];
    if (item.kind === "tool" && item.agent && !item.agent.ended && item.state === "running") n++;
  }
  return { verb: "Waiting", subject: n > 1 ? `on ${n} agents` : subject ? `on ${subject}` : "on an agent" };
}

/** What the live turn has written so far, as the terminal's "↓ 7.1k tokens"
 *  counts it: kept on the entry that opened the turn, and undefined until then. */
export function turnTokens(items: ConversationItem[]): number | undefined {
  return turnStats(items.findLast(startsTurn))?.tokens?.outputTokens || undefined;
}
