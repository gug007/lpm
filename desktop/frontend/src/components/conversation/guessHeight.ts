import { showsDiff } from "../../conversation/preview";
import type { ConversationRow } from "../../conversation/rows";

// How tall a row is taken to be before it's drawn, at no zoom. A row drawn
// once keeps its own height for when it comes back.
const GUESS: Record<ConversationRow["kind"], number> = {
  item: 96,
  steps: 44,
  agent: 72,
  agents: 120,
  plan: 120,
  proposal: 240,
  work: 46,
  day: 34,
  gap: 34,
  fork: 46,
  turnEnd: 40,
};

// One step of a run, drawn as a row of its own with its change open under it.
const STEP = 24;
const STEP_OPEN = 180;

export function guessHeight(row: ConversationRow): number {
  if (row.kind !== "steps" || !row.joins) return GUESS[row.kind];
  return row.steps.some((entry) => entry.kind === "tool" && showsDiff(entry.item)) ? STEP_OPEN : STEP;
}
