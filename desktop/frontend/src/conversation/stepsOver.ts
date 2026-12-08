import { failures } from "./failures";
import type { ConversationRow, StepEntry } from "./rows";
import { isThought } from "./stepLines";
import type { ToolItem } from "./types";

/** The calls a run of steps shows, the ones its lines stand for too. */
export const callsOf = (steps: StepEntry[]): ToolItem[] =>
  steps.flatMap((entry) => (entry.kind === "tool" ? [entry.item] : entry.calls));

/** A turn's rows, its runs of steps that the agent has written past marked `over`. */
export function markOver(rows: ConversationRow[]): ConversationRow[] {
  const words = rows.findLastIndex((row) => row.kind === "item" && row.item.kind === "text");
  return rows.map((row, i) => (i < words && row.kind === "steps" && folds(row.steps) ? { ...row, over: true } : row));
}

// One line, with the calls still failed under it, has to come out shorter than
// the run; a thought's line is none it saves. A call still running stays in view.
function folds(steps: StepEntry[]): boolean {
  const calls = callsOf(steps);
  const lines = steps.filter((entry) => !isThought(entry)).length;
  return lines > 1 + failures(calls).failed.length && calls.every((call) => call.state !== "running");
}
