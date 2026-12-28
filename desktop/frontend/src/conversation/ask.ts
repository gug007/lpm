import { sameDialog, type AgentDialog, type AgentDialogOption } from "../agentDialog";
import { fileAsked } from "../agentDialogCode";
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

/** The calls a question may be about: the live turn's still running, oldest
 *  first, but a sub-agent's, whose questions are about calls of its own. */
export function askedSteps(items: ConversationItem[]): ToolItem[] {
  const steps: ToolItem[] = [];
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (startsTurn(item)) break;
    if (item.kind === "tool" && item.state === "running" && item.agent === undefined) steps.unshift(item);
  }
  return steps;
}

/** Whether two reads show one question, whatever has been typed into it. */
export function sameQuestion(a: AgentDialog | null, b: AgentDialog | null): boolean {
  if (sameDialog(a, b)) return true;
  if (!a || !b || a.mcpForm || b.mcpForm) return false;
  return (
    a.question === b.question &&
    a.details.join("\n") === b.details.join("\n") &&
    a.more?.join("\n") === b.more?.join("\n") &&
    a.options.length === b.options.length &&
    a.options.every((option, i) => option.checked === b.options[i].checked)
  );
}

/** The live turn's entries without the question the agent waits on, which its card
 *  and the working line before it say: the step comes back with the answer. */
export function withoutQuestion(items: ConversationItem[]): ConversationItem[] {
  const asking = askedSteps(items).filter((step) => step.verb === QUESTION_VERB);
  return asking.length > 0 ? items.filter((item) => !asking.includes(item as ToolItem)) : items;
}

// How much of a long command the screen is sure to show, from its start or its end.
const NAMED_CHARS = 60;
export const squeeze = (text: string) => text.replace(/\s+/g, "");

// Claude Code's title over what a helper agent asks for: "Fetch · from the web-fetch agent".
const FROM_HELPER = / · from the .+ agent\b/;

/** How much of `name` is in `said`: 0 when it isn't there. */
function namedIn(said: string, name: string | undefined): number {
  const key = squeeze(name ?? "");
  if (key.length <= 2) return 0;
  if (said.includes(key)) return key.length;
  if (key.length <= NAMED_CHARS) return 0;
  return said.includes(key.slice(0, NAMED_CHARS)) || said.includes(key.slice(-NAMED_CHARS)) ? NAMED_CHARS : 0;
}

/** The step the question card shows whole: the call `dialog` names, the closest
 *  of several at once. A tool it doesn't name is the only one running, but a
 *  command or a file would be named: what's approved is never guessed. Not the
 *  agent's own question, which the card already reads off the screen, nor for a
 *  notice, which asks about none, nor a helper's, which asks about its own calls. */
export function stepAsked(steps: ToolItem[], dialog: AgentDialog): ToolItem | undefined {
  if (dialog.notice || dialog.details.some((line) => FROM_HELPER.test(line))) return undefined;
  const aboutFile = fileAsked(dialog.question) !== null;
  const said = squeeze(aboutFile ? dialog.question : [dialog.question, ...dialog.details, ...(dialog.more ?? [])].join(""));
  let named: ToolItem | undefined;
  let most = 0;
  for (const step of steps) {
    if (step.verb === QUESTION_VERB) continue;
    const much = Math.max(...[step.command, step.subject, step.path?.split("/").pop()].map((name) => namedIn(said, name)));
    if (much > most) [named, most] = [step, much];
  }
  if (named) return named;
  const only = steps.length === 1 ? steps[0] : undefined;
  return only && only.verb !== QUESTION_VERB && only.what !== "run" && !aboutFile && !dialog.folded ? only : undefined;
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

/** Its options read better one under another than as a row of buttons. */
export const listsOptions = (dialog: AgentDialog): boolean =>
  !!dialog.preview || dialog.options.some((option) => option.description || option.input || option.chat);

/** Its answers, and apart from them "Chat about this", which answers nothing. */
export function askAnswers(dialog: AgentDialog): { answers: AgentDialogOption[]; chat?: AgentDialogOption } {
  return { answers: dialog.options.filter((option) => !option.chat), chat: dialog.options.find((option) => option.chat) };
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
  if (!diff || diff.later) return null;
  let added = 0;
  let removed = 0;
  for (const line of diff.text.split("\n")) {
    if (line.startsWith("+")) added++;
    else if (line.startsWith("-")) removed++;
  }
  return { added, removed };
}
