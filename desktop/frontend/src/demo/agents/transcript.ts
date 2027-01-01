import type { ConversationItem, ConversationPart, ToolItem, TurnStats } from "../../conversation/types";
import type { AgentStep, SeedChange } from "../seed/types";
import { unifiedDiff } from "./editDiff";
import { formatDuration } from "../../jobsFormat";
import { basename, DIFF, type ToolStep } from "./tools";
import { contextOf, withStep } from "./turnTokens";
import { noteTurnEdit, turnFiles } from "./turnFiles";

// What each demo agent session said and did, as the Mac would read it from the
// CLI's transcript, so a demo tab's Conversation view shows what its terminal
// shows.
interface Recorded {
  items: ConversationItem[];
  steps: Map<string, ToolStep>;
  // Entries changed after they were added, by id, and when: a question once
  // it's answered.
  edits: Map<string, number>;
}

const sessions = new Map<string, Recorded>();
const NONE: ConversationItem[] = [];
// Ids run on across sessions, and across /clear's fresh start of one, as a
// transcript's never repeat.
let next = 0;

function recorded(sessionId: string): Recorded {
  let found = sessions.get(sessionId);
  if (!found) {
    found = { items: [], steps: new Map(), edits: new Map() };
    sessions.set(sessionId, found);
  }
  return found;
}

const id = () => `demo-${++next}`;
let edited = 0;

export function recordPrompt(sessionId: string, text: string, at = Date.now(), turn?: TurnStats): void {
  recorded(sessionId).items.push({ id: id(), at, kind: "prompt", text, ...(turn && { turn }) });
}

// The turn's prompt carries what the turn has used so far, as a transcript's
// does once the reply's usage is read.
function tallyStep(into: Recorded, step: AgentStep): void {
  const at = into.items.findLastIndex((item) => item.kind === "prompt");
  const prompt = into.items[at];
  if (prompt?.kind !== "prompt" || !prompt.turn) return;
  const tokens = withStep(prompt.turn.tokens, step, contextOf(into.items.slice(0, -1)));
  into.items[at] = { ...prompt, turn: { ...prompt.turn, tokens } };
  into.edits.set(prompt.id, ++edited);
}

export function recordStep(sessionId: string, step: AgentStep, at = Date.now()): void {
  const into = recorded(sessionId);
  tallyStep(into, step);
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
  const line = toolLine(step);
  into.items.push({ id: entry, at, ...line });
  if (line.what === "edit" && line.path) checkpointTurn(sessionId, into, line.path, line);
}

// A turn that edits files can be undone, from lpm's checkpoint of it.
function checkpointTurn(
  sessionId: string,
  into: Recorded,
  path: string,
  { added = 0, removed = 0, verb }: Pick<ToolItem, "added" | "removed" | "verb">,
): void {
  const prompt = into.items.findLast((item) => item.kind === "prompt");
  if (prompt?.kind !== "prompt") return;
  const turn = noteTurnEdit(sessionId, prompt.id, prompt.at ?? 0, path, { added, removed, created: verb === "Created" });
  if (!turn.undone) setCheckpoint(sessionId, prompt.id, turn.id);
}

/** A prompt's checkpoint set, or taken away as an undo of its turn does, with the
 *  files of it that went back. */
export function setCheckpoint(sessionId: string, promptId: string, checkpoint: string | undefined): void {
  const into = sessions.get(sessionId);
  const at = into?.items.findIndex((item) => item.id === promptId) ?? -1;
  const prompt = into?.items[at];
  if (!into || prompt?.kind !== "prompt") return;
  const undoneFiles = [...(turnFiles(`cp-${promptId}`)?.takenBack ?? [])];
  if (prompt.checkpoint === checkpoint && (prompt.undoneFiles?.length ?? 0) === undoneFiles.length) return;
  const { checkpoint: _, undoneFiles: __, ...rest } = prompt;
  into.items[at] = { ...rest, ...(checkpoint && { checkpoint }), ...(undoneFiles.length > 0 && { undoneFiles }) };
  into.edits.set(promptId, ++edited);
}

// A question put as a choice of answers, as the Mac reads Claude's
// AskUserQuestion: "Asking" until it's answered. Returns its entry.
export function recordAsk(sessionId: string, question: string, at = Date.now()): string {
  const entry = id();
  recorded(sessionId).items.push({
    id: entry,
    at,
    kind: "tool",
    what: "other",
    verb: "Asking",
    past: "Asked",
    subject: question,
    state: "running",
  });
  return entry;
}

// `answer` is null for a question put away unanswered.
export function recordAnswer(sessionId: string, entry: string, answer: string | null): void {
  const into = sessions.get(sessionId);
  const at = into?.items.findIndex((item) => item.id === entry) ?? -1;
  const item = into?.items[at];
  if (!into || item?.kind !== "tool") return;
  into.items[at] = { ...item, verb: "Asked", past: undefined, state: "done", note: answer ?? "No answer" };
  into.edits.set(entry, ++edited);
}

// The entries changed since edit `after`, and the newest edit's number.
export function demoEdits(sessionId: string, after: number): { ids: Set<string>; last: number } {
  const ids = new Set<string>();
  let last = after;
  for (const [entry, n] of sessions.get(sessionId)?.edits ?? []) {
    if (n <= after) continue;
    ids.add(entry);
    last = Math.max(last, n);
  }
  return { ids, last };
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

/** A fork of the whole session, as `forkId`: what was said so far. */
export function copyConversation(sessionId: string, forkId: string): void {
  const found = sessions.get(sessionId);
  if (!found || sessions.has(forkId)) return;
  sessions.set(forkId, { items: structuredClone(found.items), steps: new Map(found.steps), edits: new Map() });
}

// A fork from the entry `at`: the session up to the end of that entry's turn,
// as `forkId`, the way lpm writes a Claude fork from one message. Without
// `forkId`, only whether it can.
export function forkConversation(sessionId: string, at: string, forkId?: string): boolean {
  const found = sessions.get(sessionId);
  const from = found?.items.findIndex((item) => item.id === at) ?? -1;
  if (!found || from < 0) return false;
  if (!forkId) return true;
  const next = found.items.findIndex((item, i) => i > from && item.kind === "prompt");
  const items = structuredClone(next < 0 ? found.items : found.items.slice(0, next));
  const kept = new Set(items.map((item) => item.id));
  sessions.set(forkId, {
    items,
    steps: new Map([...found.steps].filter(([id]) => kept.has(id))),
    edits: new Map(),
  });
  return true;
}

export function forgetSession(sessionId: string): void {
  sessions.delete(sessionId);
}

export function demoConversation(sessionId: string): ConversationItem[] {
  return sessions.get(sessionId)?.items ?? NONE;
}

const agentChats = new Map<string, ConversationItem[]>();

/** The own chat of the agent call `item` sent off: what Claude asked it and
 *  the report it came back with. The same list each time, as a poll expects. */
export function demoAgentConversation(sessionId: string, item: string): ConversationItem[] | null {
  const step = sessions.get(sessionId)?.steps.get(item);
  const owner = sessions.get(sessionId)?.items.find((entry) => entry.id === item);
  if (!step?.agent || !owner) return null;
  const key = `${sessionId}/${item}`;
  let chat = agentChats.get(key);
  if (!chat) {
    const at = owner.at ?? Date.now();
    chat = [{ id: `${item}-asked`, at, kind: "prompt", text: step.result, origin: { via: "claude" } }];
    if (step.agent.report) {
      const back = at + (step.agent.took ?? 0) * 1000;
      chat.push({ id: `${item}-report`, at: back, kind: "text", text: step.agent.report });
    }
    agentChats.set(key, chat);
  }
  return chat;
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
    case "ExitPlanMode":
      return { ...line, code: false, what: "other", verb: "Proposed a plan", subject: "", plan: result };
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
  if (step.label === "ExitPlanMode") return [{ label: "", style: "markdown", text: step.result }];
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
