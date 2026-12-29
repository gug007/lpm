import type { ConversationRow, StepEntry } from "./rows";
import { thoughtGistOf } from "./thoughtGist";
import type { ToolItem } from "./types";

/** A line of a run of steps in the compact chat: a step, and the thought that
 *  came with it, shown at the line's end rather than on a line of its own. */
export interface StepLine {
  entry: StepEntry;
  thought?: ToolItem;
}

export const isThought = (entry: StepEntry) => entry.kind === "tool" && entry.item.what === "think";
const joins = (entry: StepEntry) => entry.kind === "tool" && isThought(entry) && !thoughtGistOf(entry.item);

// A thought joins the step it led to, or the one before it when it's last in
// the run; one with no step to join, or one after another, keeps its line, and
// so does one with words, for its first sentence to show beside its time.
export function stepLines(steps: StepEntry[]): StepLine[] {
  const lines: StepLine[] = [];
  for (let i = 0; i < steps.length; i++) {
    const entry = steps[i];
    if (entry.kind === "tool" && joins(entry)) {
      const next = steps[i + 1];
      if (next && !isThought(next)) {
        lines.push({ entry: next, thought: entry.item });
        i++;
        continue;
      }
      const before = lines.at(-1);
      if (!next && before && !before.thought && !isThought(before.entry)) {
        before.thought = entry.item;
        continue;
      }
    }
    lines.push({ entry });
  }
  return lines;
}

/** How long a thought took, from its "Thought for 24s"; none when it was too short to say. */
export function thoughtTime(verb: string): string | undefined {
  return /^Thought for (.+)$/.exec(verb)?.[1];
}

/** Steps right under the words that said they'd take them, which the compact chat keeps close. */
export const hugsWords = (above: ConversationRow | undefined, row: ConversationRow) =>
  row.kind === "steps" && above?.kind === "item" && above.item.kind === "text";

const isPrompt = (row: ConversationRow | undefined) => row?.kind === "item" && row.item.kind === "prompt";

/** A line that stands between one turn and the next. */
export const isBetweenTurns = ({ kind }: ConversationRow) => kind === "day" || kind === "gap" || kind === "fork";

/** A prompt that starts a new turn, under the last one's end rather than a day or gap line. */
export const opensNextTurn = (above: ConversationRow | undefined, row: ConversationRow) =>
  isPrompt(row) && above !== undefined && !isBetweenTurns(above);

/** The room above a row in the conversation's list: a prompt sits with its own
 *  work, well clear of the turn before. */
export function spaceAbove(above: ConversationRow | undefined, row: ConversationRow, compact: boolean): string {
  if (!above || (row.kind === "steps" && row.joins?.above)) return "";
  if (above.kind === "work" && above.open) return compact ? "pt-0.5" : "pt-2.5";
  if (opensNextTurn(above, row) || row.kind === "fork") return "pt-8";
  if (isPrompt(above)) return "pt-3";
  return compact && hugsWords(above, row) ? "pt-0.5" : "pt-2.5";
}
