import { AGENT_FLAGS } from "./agentFlags";
import { SHELL_WORD } from "./commandWords";
import { findAICLI } from "./slashCommands";
import type { AICLI } from "./types";

// Where a typed prompt goes in an agent's launch command: over the task the
// command brings of its own, or into an empty range when it brings none.
export interface PromptSlot {
  start: number;
  end: number;
  // What stands between the command and a prompt it had no place for.
  lead: string;
  // Where the task starts, with the flag that carries it (`gemini -i "…"`).
  // Absent when there is no task.
  taskFrom?: number;
}

interface Word {
  text: string;
  start: number;
  end: number;
}

const QUOTED = /"(?:[^"\\]|\\.)*"|'[^']*'/gs;
const ONE_QUOTED = /^(?:"(?:[^"\\]|\\.)*"|'[^']*'(?:\\''[^']*')*)$/s;
const SUBSTITUTED = /^"(?:[^\\]|\\.)*?(?:\$\(|`)/s;
const SLASH_COMMAND = /^\/[\w:-]+$/;
const FOLDER = /^["'.~]|\//;

// The words after the agent's name, or null when they aren't one plain command:
// an operator, a second line, or a quote nothing closes.
function plainWords(cmd: string, from: number): Word[] | null {
  const words: Word[] = [];
  let at = from;
  for (const m of cmd.slice(from).matchAll(SHELL_WORD)) {
    const start = from + m.index;
    if (/\S|\n/.test(cmd.slice(at, start)) || /[;&|<>()`]/.test(m[0].replace(QUOTED, ""))) return null;
    at = start + m[0].length;
    words.push({ text: m[0], start, end: at });
  }
  return cmd.slice(at).trim() ? null : words;
}

const isTask = (text: string) =>
  ONE_QUOTED.test(text) ? !SUBSTITUTED.test(text) : SLASH_COMMAND.test(text);

function slotIn(cli: AICLI, words: Word[], from: number): PromptSlot | null {
  const flags = AGENT_FLAGS[cli];
  const tasks: PromptSlot[] = [];
  // The end of the last word a prompt can follow, not one that a flag before it
  // may go on taking values from.
  let after = from;
  let taking: "one" | "several" | "prompt" | "unknown" | null = null;
  let flagAt = from;
  let reads: "prompt" | "folder" | "session" = cli === "opencode" ? "folder" : "prompt";
  let first = true;
  let flagsOver = false;

  for (const { text, start, end } of words) {
    if (taking === "one") {
      taking = null;
      after = end;
    } else if (!flagsOver && text.startsWith("-")) {
      if (taking === "prompt" || text === "-") return null;
      const eq = text.indexOf("=");
      const name = eq > 0 ? text.slice(0, eq) : text;
      const prompt = flags.prompt.includes(name);
      flagsOver = text === "--";
      flagAt = start;
      if (eq > 0 || flagsOver || flags.alone.includes(name)) taking = null;
      else if (prompt) taking = "prompt";
      else taking = flags.one.includes(name) ? "one" : flags.several.includes(name) ? "several" : "unknown";
      if (!taking || prompt) after = end;
      if (eq > 0 && prompt) {
        const value = text.slice(eq + 1);
        if (/["']/.test(value) && !isTask(value)) return null;
        tasks.push({ start: start + eq + 1, end, lead: "", taskFrom: start });
      }
    } else if (taking === "prompt") {
      if (/["']/.test(text) && !isTask(text)) return null;
      tasks.push({ start, end, lead: "", taskFrom: flagAt });
      taking = null;
      after = end;
    } else if (taking === "several") {
      continue;
    } else if (taking === "unknown") {
      if (/["']/.test(text)) return null;
    } else {
      after = end;
      const leads = first;
      first = false;
      if (leads && flags.promptWords.includes(text)) {
        reads = "prompt";
        first = true;
      } else if (leads && flags.sessionWords.includes(text)) reads = "session";
      else if (reads === "prompt" && isTask(text)) tasks.push({ start, end, lead: "", taskFrom: start });
      else if (reads === "session" ? /["']/.test(text) : !(reads === "folder" && leads && FOLDER.test(text))) return null;
    }
  }
  if (tasks.length > 1 || (tasks.length === 1 && taking === "prompt")) return null;
  const lead = reads === "folder" && taking !== "prompt" ? " --prompt " : " ";
  return tasks[0] ?? { start: after, end: after, lead };
}

// Null when the command starts no agent, or its own task can't be told apart
// from the rest with certainty: a pipe, a script, several quoted parts, `$(…)`.
export function promptSlot(cmd: string): PromptSlot | null {
  const found = findAICLI(cmd);
  if (!found) return null;
  const before = cmd.slice(0, found.end).replace(QUOTED, "");
  const words = /["']/.test(before) ? null : plainWords(cmd, found.end);
  const slot = words && slotIn(found.cli, words, found.end);
  const ownTask = slot?.taskFrom !== undefined;
  return ownTask && /[|<>()`\n]/.test(before) ? null : slot;
}

// The agent a prompt can be handed to as `cmd` launches it.
export function promptAgent(cmd: string | undefined | null): AICLI | null {
  return cmd && promptSlot(cmd) ? (findAICLI(cmd)?.cli ?? null) : null;
}

// `cmd` with its agent started on no task, for a prompt pasted into it.
export function withoutTask(cmd: string): string {
  const slot = promptSlot(cmd);
  if (slot?.taskFrom === undefined) return cmd;
  return cmd.slice(0, slot.taskFrom).trimEnd() + cmd.slice(slot.end);
}
