import type { ConversationItem, ConversationPart, ToolItem } from "../../conversation/types";
import type { AgentStep, SeedChange } from "../seed/types";
import { unifiedDiff } from "./editDiff";
import { formatDuration } from "../../jobsFormat";
import { basename, DIFF, type ToolStep } from "./tools";

// What each demo agent session said and did, as the Mac would read it from the
// CLI's transcript, so a demo tab's Conversation view shows what its terminal
// shows.
interface Recorded {
  items: ConversationItem[];
  steps: Map<string, ToolStep>;
}

const sessions = new Map<string, Recorded>();
const NONE: ConversationItem[] = [];
// Ids run on across sessions, and across /clear's fresh start of one, as a
// transcript's never repeat.
let next = 0;

function recorded(sessionId: string): Recorded {
  let found = sessions.get(sessionId);
  if (!found) {
    found = { items: [], steps: new Map() };
    sessions.set(sessionId, found);
  }
  return found;
}

const id = () => `demo-${++next}`;

export function recordPrompt(sessionId: string, text: string, at = Date.now()): void {
  recorded(sessionId).items.push({ id: id(), at, kind: "prompt", text });
}

export function recordStep(sessionId: string, step: AgentStep, at = Date.now()): void {
  const into = recorded(sessionId);
  if (step.kind === "thinking") {
    if (!step.words) return;
    const verb = step.secs ? `Thought for ${formatDuration(step.secs)}` : "Thought";
    into.items.push({ id: id(), at, kind: "tool", what: "think", verb, state: "done", thinking: step.words });
    return;
  }
  const entry = id();
  if (step.kind === "text") {
    into.items.push({ id: entry, at, kind: "text", text: step.text });
    return;
  }
  into.steps.set(entry, step);
  into.items.push({ id: entry, at, ...toolLine(step) });
}

export interface RecordedTurn {
  prompt: string;
  steps: AgentStep[];
  // From the prompt to its last step.
  ms: number;
}

// A session's turns, oldest first, to draw again.
export function demoTurns(sessionId: string): RecordedTurn[] {
  const found = sessions.get(sessionId);
  const turns: (RecordedTurn & { at: number })[] = [];
  for (const item of found?.items ?? []) {
    if (item.kind === "prompt") {
      turns.push({ prompt: item.text, steps: [], ms: 0, at: item.at ?? 0 });
      continue;
    }
    const turn = turns.at(-1);
    const step: AgentStep | undefined = item.kind === "text" ? { kind: "text", text: item.text } : found?.steps.get(item.id);
    if (!turn || !step) continue;
    turn.steps.push(step);
    turn.ms = (item.at ?? turn.at) - turn.at;
  }
  return turns.map(({ at: _, ...turn }) => turn);
}

// Back to before the session's prompt `n` (its first is 0), as Claude's /rewind
// goes; that prompt's text, or null when there's no such prompt.
export function rewindConversation(sessionId: string, n: number): string | null {
  const found = sessions.get(sessionId);
  if (!found) return null;
  const at = found.items.map((item, i) => (item.kind === "prompt" ? i : -1)).filter((i) => i >= 0)[n];
  const prompt = at === undefined ? undefined : found.items[at];
  if (prompt?.kind !== "prompt") return null;
  found.items = found.items.slice(0, at);
  return prompt.text;
}

export function forgetSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export function demoConversation(sessionId: string): ConversationItem[] {
  return sessions.get(sessionId)?.items ?? NONE;
}

function toolLine(step: ToolStep): Omit<ToolItem, "id" | "at"> {
  const { label, arg, result, todos, agent } = step;
  if (todos) return { kind: "tool", state: "done", what: "other", verb: "Updated the to-do list", subject: "", todos };
  if (agent) return { kind: "tool", state: "done", what: "other", verb: "Ran agent", subject: arg, agent };
  const diff = DIFF.exec(result);
  const counts = diff ? { added: Number(diff[1]), removed: Number(diff[2] ?? 0) } : {};
  const line = { kind: "tool" as const, state: "done" as const, code: true };
  switch (label) {
    case "Read":
      return { ...line, what: "read", verb: "Read", subject: basename(arg), path: arg };
    case "Grep":
    case "Glob":
      return { ...line, what: "search", verb: "Searched", subject: arg };
    case "Write":
      if (diff && !diff[2]) {
        return { ...line, what: "edit", verb: "Created", subject: basename(arg), path: arg, added: Number(diff[1]) };
      }
    // falls through: a write over a file is an edit of it
    case "Edit":
      return { ...line, what: "edit", verb: "Edited", subject: basename(arg), path: arg, ...counts };
    case "Bash":
      return { ...line, what: "run", verb: "Ran", subject: arg, note: result };
    default:
      return { ...line, what: "other", verb: "Used", subject: label, note: result };
  }
}

// What a step's line opens to. An edit shows what it changed in `changes`, the
// project's working tree against HEAD.
export function demoStepParts(
  sessionId: string,
  item: string,
  changes: readonly SeedChange[] = [],
): ConversationPart[] | null {
  const step = sessions.get(sessionId)?.steps.get(item);
  if (!step) return null;
  if (step.agent) {
    return [
      { label: "Task", style: "markdown", text: step.result },
      { label: "Output", style: "markdown", text: step.agent.report ?? "" },
    ];
  }
  if (step.label === "Bash") {
    return [
      { label: "Command", style: "code", text: step.arg },
      { label: "Output", style: "code", text: step.result },
    ];
  }
  if (step.label === "Grep" || step.label === "Glob") {
    return [{ label: "Pattern", style: "code", text: step.arg }, { label: "Found", style: "code", text: step.result }];
  }
  const file: ConversationPart = { label: "File", style: "code", text: step.arg };
  const change = step.label === "Edit" || step.label === "Write" ? changes.find((c) => c.path === step.arg) : undefined;
  if (change?.status === "added") return [file, { label: "Contents", style: "code", text: change.modified }];
  if (change?.status === "modified") return [file, { label: "", style: "diff", text: unifiedDiff(change.original, change.modified) }];
  return [file];
}
