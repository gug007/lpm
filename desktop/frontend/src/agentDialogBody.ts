// What a dialog read off an agent's screen asks, from the rows above its
// options: the question, and the lines about it (agentDialog.ts).

import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import { FORM_TABS } from "./agentDialogForm";

export const SOLID_RULE = /^\s*[─━═]{20,}\s*$/;
export const ANY_RULE = /^\s*[─━═╌┄┈┅╍-]{8,}\s*$/;
export const TRANSCRIPT_LINE = /^\s*[•⏺✔✓✗✻✶]\s/;
const REFUSAL = /^(?:no|deny)\b/i;
// Claude draws a question longer than one row beside a │ gutter, with a lone │
// between its paragraphs.
const GUTTER = /^\s*│ ?/;
const TIP = /^\s*Tip:/i;
export const MAX_BODY_LINES = 24;
const MAX_DETAILS = 3;
// A row this close to the screen's width was wrapped by the CLI itself, so the
// indented row under it carries on the same label rather than describing it.
export const WRAP_MARGIN = 25;

export const isBlank = (line: string) => line.trim() === "";

/** The rows above the options that say what is being asked, top first, up to
 *  where the dialog starts: a full-width rule, or the transcript's last entry.
 *  Blank rows and rules come back as "", so paragraphs stay apart. */
export function readBody(lines: string[], first: number): string[] {
  const body: string[] = [];
  let filled = 0;
  for (let i = first - 1; i >= 0 && filled < MAX_BODY_LINES; i--) {
    const line = lines[i];
    if (SOLID_RULE.test(line) || TRANSCRIPT_LINE.test(line)) break;
    if (isBlank(line) || ANY_RULE.test(line)) body.unshift("");
    else if (!TIP.test(line) && !FORM_TABS.test(line)) {
      body.unshift(line.trimEnd());
      filled++;
    }
  }
  return body;
}

/** Rows of one question back into its text: a paragraph's rows joined by
 *  spaces, its paragraphs by newlines. */
export function joinRows(rows: string[]): string {
  const paragraphs: string[][] = [[]];
  for (const row of rows) {
    if (row) paragraphs[paragraphs.length - 1].push(row);
    else if (paragraphs[paragraphs.length - 1].length) paragraphs.push([]);
  }
  return paragraphs
    .filter((paragraph) => paragraph.length)
    .map((paragraph) => paragraph.join(" "))
    .join("\n");
}

/** Where the question sits in the body: the gutter's rows, or else the first
 *  row ending in "?" and the rows above it the CLI wrapped at the edge. */
function questionRows(body: string[], cols: number): [number, number] | null {
  const gutter = body.findIndex((row) => GUTTER.test(row));
  if (gutter >= 0) {
    let end = gutter;
    while (end + 1 < body.length && GUTTER.test(body[end + 1])) end++;
    return [gutter, end];
  }
  const end = body.findIndex((row) => row.endsWith("?"));
  if (end < 0) return null;
  let start = end;
  while (start > 0 && body[start - 1].length >= cols - WRAP_MARGIN) start--;
  return [start, end];
}

export function splitBody(body: string[], cols: number): Pick<AgentDialog, "question" | "details"> {
  const span = questionRows(body, cols);
  const inQuestion = (i: number) => !!span && i >= span[0] && i <= span[1];
  const question = span
    ? joinRows(body.slice(span[0], span[1] + 1).map((row) => row.replace(GUTTER, "").trim()))
    : "";
  const details = body
    .filter((row, i) => row && !inQuestion(i))
    .map((row) => row.trim())
    .slice(0, MAX_DETAILS);
  return { question, details };
}

/** A dialog without numbers says what it is in its top row ("Claude wants to
 *  use Calculator"), and about it in the paragraphs under that. */
export function splitTitled(body: string[]): Pick<AgentDialog, "question" | "details"> {
  const rows = body.map((row) => row.replace(GUTTER, "").trim());
  const top = rows.findIndex(Boolean);
  if (top < 0) return { question: "", details: [] };
  const details = joinRows(rows.slice(top + 1)).split("\n").filter(Boolean);
  return { question: rows[top], details: details.slice(0, MAX_DETAILS) };
}

/** Whether picking `option` says no to what the agent asked: the agent then
 *  waits to hear what to do instead. */
export function refuses(option: AgentDialogOption): boolean {
  return REFUSAL.test(option.label);
}
