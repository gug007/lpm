import type { ConversationItem, ConversationPart, ToolItem } from "../../conversation/types";
import type { AgentStep } from "../seed/types";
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
  if (step.kind === "thinking") return;
  const into = recorded(sessionId);
  const entry = id();
  if (step.kind === "text") {
    into.items.push({ id: entry, at, kind: "text", text: step.text });
    return;
  }
  into.steps.set(entry, step);
  into.items.push({ id: entry, at, ...toolLine(step) });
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
        return { ...line, what: "edit", verb: "Created", subject: basename(arg), path: arg, note: `${diff[1]} lines` };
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

// What a step's line opens to.
export function demoStepParts(sessionId: string, item: string): ConversationPart[] | null {
  const step = sessions.get(sessionId)?.steps.get(item);
  if (!step) return null;
  if (step.agent) {
    return [
      { label: "Task", style: "markdown", text: step.result },
      { label: "Output", style: "markdown", text: step.agent.report ?? "" },
    ];
  }
  if (step.todos) {
    return [
      {
        label: "To-dos",
        style: "markdown",
        text: step.todos.map((todo) => `- [${todo.state === "done" ? "x" : " "}] ${todo.text}`).join("\n"),
      },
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
  return [{ label: "File", style: "code", text: step.arg }];
}
