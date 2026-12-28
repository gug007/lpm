import { NAMED_RULE } from "../agentDialog";
import { RULE } from "./screenTail";

// Claude Code's /rewind, read off its terminal screen: the list of prompts to go
// back to, then the menu of what to restore. The twin of
// src-tauri/src/agent_rewind.rs, which reads it for the phone: keep the two in step.

export const RESTORE_BOTH = "Restore code and conversation";
export const RESTORE_CHAT = "Restore conversation";

const TITLE = /^\s{1,3}Rewind\s*$/;
const SELECTED = /^\s{1,4}❯\s+(\S.*?)\s*$/;
const OPTION = /^\s*(?:❯\s*)?(\d{1,2})\.\s+(\S.*?)\s*$/;
const INPUT = /^[❯!]\s+(\S.*?)\s*$/;
const INPUT_BOX = /^[❯›!#]/;
// The rule over a box that shows an earlier prompt, reached with ↑.
const HISTORY = /^─+ History \d+\/\d+ ─+\s*$/;
const CURRENT = "(current)";
// The end of a list too long for the screen, "(current)" among what's out of sight.
const MORE_BELOW = /^\s*↓ \d+ more\s*$/;
const QUOTED = /^\s{1,4}│\s?(.*?)\s*$/;
const AGE = /^\(.*\)$/;

function underTitle(rows: string[]): string[] | null {
  for (let i = rows.length - 1; i >= 0; i--) if (TITLE.test(rows[i])) return rows.slice(i + 1);
  return null;
}

/** The list's rows, when the screen shows the list rather than its menu. */
export function rewindList(rows: string[]): string[] | null {
  const list = underTitle(rows);
  return list?.some((row) => row.trim().endsWith(CURRENT) || MORE_BELOW.test(row)) ? list : null;
}

/** The prompt the list has selected ("(current)" for none). */
export function rewindSelected(rows: string[]): string | null {
  for (const row of rewindList(rows) ?? []) {
    const m = SELECTED.exec(row);
    if (m) return m[1];
  }
  return null;
}

/** The key that picks `label` in the menu of what to restore. */
export function rewindOption(rows: string[], label: string): string | null {
  for (const row of underTitle(rows) ?? []) {
    const m = OPTION.exec(row);
    if (m && m[2] === label) return m[1];
  }
  return null;
}

/** The prompt the menu goes back to before: its first few lines. */
export function rewindQuote(rows: string[]): string | null {
  const quoted = (underTitle(rows) ?? []).flatMap((row) => QUOTED.exec(row)?.[1] ?? []);
  if (AGE.test(quoted[quoted.length - 1] ?? "")) quoted.pop();
  return quoted.join(" ").trim() || null;
}

export const showsRewind = (rows: string[]): boolean => underTitle(rows) !== null;
export const showsRewindMenu = (rows: string[]): boolean => rewindOption(rows, RESTORE_CHAT) !== null;

// The input box's rows, between its two rules. The one above them carries the
// session's name once it has one.
function inputRows(rows: string[]): string[] {
  const rules = rows.flatMap((row, i) => (RULE.test(row) || NAMED_RULE.test(row) ? [i] : []));
  return rules.length < 2 ? [] : rows.slice(rules[rules.length - 2] + 1, rules[rules.length - 1]);
}

const inputRow = (rows: string[]): string | null => inputRows(rows)[0] ?? null;

/** Everything the agent's input box holds, wrapped as it's drawn. */
export const agentInputText = (rows: string[]): string =>
  inputRows(rows)
    .map((row, i) => (i === 0 ? row.replace(INPUT_BOX, "") : row).trim())
    .join("\n");

/** What the agent's input box holds: a rewound prompt comes back there. Prompts
 *  above in the transcript look the same. */
export function agentInput(rows: string[]): string | null {
  return INPUT.exec(inputRow(rows) ?? "")?.[1] ?? null;
}

/** The input box's first row as drawn, null while the box isn't up: a panel a command opens takes its place. */
export function inputBoxRow(rows: string[]): string | null {
  const row = inputRow(rows);
  return row !== null && INPUT_BOX.test(row) ? row.trimEnd() : null;
}

/** Whether what's typed in the box goes to the shell. */
export const inShellMode = (rows: string[]): boolean => inputBoxRow(rows)?.startsWith("!") ?? false;

/** Whether the box shows a prompt from the agent's history rather than one written or queued. */
export const showsHistory = (rows: string[]): boolean => rows.some((row) => HISTORY.test(row));

export const showsInput = (rows: string[]): boolean => inputBoxRow(rows) !== null;

// How Claude shows a long paste or an image, numbered across the session,
// where lpm's prompt has its own numbering or the text itself.
const LABELS = /\[(?:Pasted text|Image) #\d+[^\]]*\]/g;

/** The words of `text` without the labels Claude shows for pastes and images. */
export const bare = (text: string) => text.replace(LABELS, " ").split(/\s+/).filter(Boolean).join(" ");

const firstLine = (prompt: string) => bare(prompt.split("\n").find((line) => line.trim()) ?? "");

/** Whether a row of the list shows `prompt`: its first line, cut with "…" when
 *  it doesn't fit or more lines follow. */
export function showsPrompt(row: string, prompt: string): boolean {
  const line = firstLine(prompt);
  const shown = bare(row);
  if (shown.endsWith("…")) {
    const head = shown.slice(0, -1).trimEnd();
    return head !== "" && line.startsWith(head);
  }
  return shown !== "" && shown === line;
}

const unspaced = (text: string) => text.replaceAll(" ", "");

/** Whether the menu's quote, wrapped to the screen, can be `prompt`'s: prompts
 *  a row cuts to the same words are told apart by the words after. */
export function quotesPrompt(quote: string, prompt: string): boolean {
  const shown = unspaced(bare(quote)).replace(/…$/, "");
  const line = unspaced(firstLine(prompt));
  if (!shown || !line) return shown === line;
  return shown.startsWith(line) || line.startsWith(shown);
}
