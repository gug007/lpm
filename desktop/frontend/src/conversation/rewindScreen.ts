// Claude Code's /rewind, read off its terminal screen: the list of prompts to go
// back to, then the menu of what to restore. The twin of
// src-tauri/src/agent_rewind.rs, which reads it for the phone: keep the two in step.

export const RESTORE_BOTH = "Restore code and conversation";
export const RESTORE_CHAT = "Restore conversation";

const TITLE = /^\s{1,3}Rewind\s*$/;
const SELECTED = /^\s{1,4}❯\s+(\S.*?)\s*$/;
const OPTION = /^\s*(?:❯\s*)?(\d{1,2})\.\s+(\S.*?)\s*$/;
const INPUT = /^❯\s(\S.*?)\s*$/;
const RULE = /^\s*[─━]{20,}\s*$/;
const CURRENT = "(current)";

function underTitle(rows: string[]): string[] | null {
  for (let i = rows.length - 1; i >= 0; i--) if (TITLE.test(rows[i])) return rows.slice(i + 1);
  return null;
}

/** The list's rows, when the screen shows the list rather than its menu. */
export function rewindList(rows: string[]): string[] | null {
  const list = underTitle(rows);
  return list?.some((row) => row.trim().endsWith(CURRENT)) ? list : null;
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

export const showsRewind = (rows: string[]): boolean => underTitle(rows) !== null;
export const showsRewindMenu = (rows: string[]): boolean => rewindOption(rows, RESTORE_CHAT) !== null;

/** What the agent's input box holds, the row between its two rules: a rewound
 *  prompt comes back there. Prompts above in the transcript look the same. */
export function agentInput(rows: string[]): string | null {
  const rules = rows.flatMap((row, i) => (RULE.test(row) ? [i] : []));
  if (rules.length < 2) return null;
  const top = rules[rules.length - 2];
  return INPUT.exec(rows[top + 1] ?? "")?.[1] ?? null;
}

// How Claude shows a long paste or an image, numbered across the session,
// where lpm's prompt has its own numbering or the text itself.
const LABELS = /\[(?:Pasted text|Image) #\d+[^\]]*\]/g;

/** The words of `text` without the labels Claude shows for pastes and images. */
export const bare = (text: string) => text.replace(LABELS, " ").split(/\s+/).filter(Boolean).join(" ");

/** Whether a row of the list shows `prompt`: its first line, cut with "…" when
 *  it doesn't fit or more lines follow. */
export function showsPrompt(row: string, prompt: string): boolean {
  const line = bare(prompt.split("\n").find((l) => l.trim()) ?? "");
  const shown = bare(row);
  if (shown.endsWith("…")) {
    const head = shown.slice(0, -1).trimEnd();
    return head !== "" && line.startsWith(head);
  }
  return shown !== "" && shown === line;
}
