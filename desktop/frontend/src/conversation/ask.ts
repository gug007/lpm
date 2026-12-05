import type { AgentDialogOption } from "../agentDialog";
import { startsTurn } from "./teammates";
import type { ConversationItem, ConversationPart, ToolItem } from "./types";

// What the agent wants to do, by the verb its waiting step carries.
const WANTS: Record<string, string> = {
  Editing: "edit",
  Writing: "write",
  Reading: "read",
  Fetching: "fetch",
  Searching: "search for",
  "Searching the web": "search the web for",
  "Using skill": "use",
};

const QUESTION_VERB = "Asking";

/** The step an agent asking for approval waits on: the live turn's newest call
 *  still running. */
export function waitingStep(items: ConversationItem[]): ToolItem | undefined {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (startsTurn(item)) return undefined;
    if (item.kind === "tool" && item.state === "running") return item;
  }
  return undefined;
}

/** The step the question card shows whole: the waiting step, unless it's the
 *  agent's own question, which the card already reads off the screen. */
export function askedStep(items: ConversationItem[]): ToolItem | undefined {
  const step = waitingStep(items);
  return step?.verb === QUESTION_VERB ? undefined : step;
}

/** "Claude wants to edit deploy.yml", or null when the step's verb doesn't say
 *  what it wants approved. */
export function askTitle(agent: string, step: ToolItem | undefined): string | null {
  if (!step) return null;
  if (step.what === "run") return `${agent} wants to run a command`;
  const wants = WANTS[step.verb];
  if (!wants) return null;
  return step.subject ? `${agent} wants to ${wants} ${step.subject}` : null;
}

export const RECOMMENDED = /\s*\(recommended\)\s*$/i;
const TYPE_SOMETHING = /^type something\.?$/i;

/** An answer as the card words it: the "(Recommended)" an agent tags its pick
 *  with becomes a badge, and the CLI's "Type something." reads as the choice it is. */
export function optionText(option: AgentDialogOption): { label: string; recommended: boolean } {
  if (option.typed && TYPE_SOMETHING.test(option.label)) return { label: "Something else", recommended: false };
  const label = option.label.replace(RECOMMENDED, "");
  return label && label !== option.label ? { label, recommended: true } : { label: option.label, recommended: false };
}

/** The lines a proposed diff adds and removes. */
export function diffCounts(parts: ConversationPart[]): { added: number; removed: number } | null {
  const diff = parts.find((part) => part.style === "diff");
  if (!diff) return null;
  let added = 0;
  let removed = 0;
  for (const line of diff.text.split("\n")) {
    if (line.startsWith("+")) added++;
    else if (line.startsWith("-")) removed++;
  }
  return { added, removed };
}
