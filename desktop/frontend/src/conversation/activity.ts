import { waitingStep } from "./ask";
import { opensTurn, startsTurn } from "./teammates";
import type { ConversationItem } from "./types";

export interface WorkingActivity {
  verb: string;
  subject?: string;
  code?: boolean;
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
  return { verb: step.verb, subject: step.subject, code: step.code };
}

/** What the live turn has written so far, as the terminal's "↓ 7.1k tokens"
 *  counts it: kept on the entry that opened the turn, and undefined until then. */
export function turnTokens(items: ConversationItem[]): number | undefined {
  const opened = items.findLast(startsTurn);
  return (opensTurn(opened) && opened.turn?.tokens?.outputTokens) || undefined;
}
