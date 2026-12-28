// What a dialog read off an agent's screen asks, from the rows above its
// options: the question, and the lines about it (agentDialog.ts).

import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import { ASK_TABS, FORM_TABS, wrappedTabs } from "./agentDialogForm";
import { joinWrapped, rowWidth, startsLine, WRAP_MARGIN, wrapped } from "./agentDialogWrap";

// A panel's top edge (▔) also starts a dialog: what Claude Code asks on resuming one.
export const SOLID_RULE = /^\s*[─━═▔]{20,}\s*$/;
export const ANY_RULE = /^\s*[─━═╌┄┈┅╍-]{8,}\s*$/;
// The rule a named session's name is drawn in, under the dialog's hint.
export const NAMED_RULE = /^\s*[─━]{2,} \S.*? [─━]+\s*$/;
export const TRANSCRIPT_LINE = /^\s*[•⏺✔✓✗✻✶▸]\s/;
export const TYPED = /^(?:type something\.?|chat about this)$/i;
export const CANCEL_HINT = /\besc to cancel\b/i;
// The top of a panel, whose hint is out of sight in one taller than the screen.
export const PANEL_EDGE = /^\s*▔{20,}\s*$/;
export const KEY_HINT = /\s\((?:[a-z]|esc|shift\+tab|tab)\)$/i;
const REFUSAL = /^(?:no|deny)\b/i;
// Claude draws a question longer than one row beside a │ gutter, with a lone │
// between its paragraphs.
export const GUTTER = /^\s*│ ?/;
const TIP = /^\s*Tip:/i;
/** Claude Code's title over a command it wants to run. */
export const SHELL_TITLE = /^(?:Bash|PowerShell) command$/;
// Between a label and its value set apart in columns: "Started as    another account".
const GAP = / {2,}/;
// The hint Claude right-aligns on a sub-agent's dialog's top row.
const REPORT_HINT = /\s{2,}ctrl\+\S+(?: \S)? to report\b.*$/i;
// Where a prompt is among the several waiting, at the end of its top row: "2 of 3".
const COUNT_HINT = /\s{3,}(\d+ of \d+)\s*$/;
const LISTED = /^(?:[-*•]|\d{1,2}[.)])\s/;
// How far up a dialog goes that has nothing drawn over it.
const MAX_BODY_LINES = 24;
const MAX_DETAILS = 3;

export const isBlank = (line: string) => line.trim() === "";
const withoutHints = (row: string) => row.replace(REPORT_HINT, "").replace(COUNT_HINT, "");
const saysNothing = (row: string) => isBlank(row.replace(GUTTER, ""));

/** The row over the dialog whose options start at `first`: the full-width rule
 *  or the "Ask" tabs Claude draws over one, over which it only says where its
 *  plan goes, however long the dialog is. Without either, the transcript's last
 *  entry, or as far up as such a dialog reaches. -1 when `folded`: a dialog with
 *  its top folded away takes the whole screen. */
function rowOver(lines: string[], first: number, folded: boolean): number {
  let filled = 0;
  let reach = -1;
  for (let i = first - 1; i >= 0; i--) {
    const line = lines[i];
    if (SOLID_RULE.test(line) || ASK_TABS.test(line)) return i;
    if (TRANSCRIPT_LINE.test(line)) return Math.max(i, reach);
    const says = !isBlank(line) && !ANY_RULE.test(line) && !TIP.test(line) && !FORM_TABS.test(line);
    if (says && ++filled === MAX_BODY_LINES) reach = i - 1;
  }
  return folded ? -1 : reach;
}

/** The rows above the options that say what is being asked, top first, up to
 *  where the dialog starts. Blank rows and rules come back as "", so paragraphs
 *  stay apart. */
export function readBody(lines: string[], first: number, folded = false): string[] {
  const over = rowOver(lines, first, folded);
  const body: string[] = [];
  for (let i = first - 1; i >= Math.max(over, 0); i--) {
    const line = lines[i];
    if (FORM_TABS.test(line)) body.splice(0, wrappedTabs(lines, i));
    if (i === over) break;
    if (isBlank(line) || ANY_RULE.test(line)) body.unshift("");
    else if (!TIP.test(line) && !FORM_TABS.test(line)) body.unshift(line.trimEnd());
  }
  return body;
}

/** What Claude says about the call under its last dashed rule, above the
 *  question: why a command needs approval, what an MCP tool does, with the rows
 *  it wrapped joined back. A card that shows the call itself in place of the
 *  details shows these with it. None without such a rule. */
export function readRemarks(lines: string[], first: number, cols: number): string[] {
  const titled = splitAskedInTitle(readBody(lines, first), cols);
  if (titled) return titled.about;
  const rows: string[] = [];
  let ruled = false;
  const over = rowOver(lines, first, false);
  for (let i = first - 1; i > over; i--) {
    const line = lines[i];
    if (ANY_RULE.test(line)) {
      ruled = true;
      break;
    }
    if (isBlank(line)) rows.unshift("");
    else if (!TIP.test(line)) rows.unshift(line.trimEnd());
  }
  const span = ruled ? questionRows(rows, cols) : null;
  if (!span) return [];
  const remarks: string[] = [];
  let above = "";
  for (const row of rows.slice(0, span[0])) {
    if (!row) {
      above = "";
      continue;
    }
    if (above && remarks.length && wrapped(above, row, cols)) remarks.push(joinWrapped(remarks.pop()!, above, row, cols));
    else remarks.push(row.replace(GUTTER, "").trim());
    above = row;
  }
  return remarks;
}

/** Rows back into the paragraphs the CLI wrapped them from. */
function joinRows(rows: string[], cols: number): string[] {
  const paragraphs: string[] = [];
  let above = "";
  for (const row of rows) {
    if (saysNothing(row)) above = "";
    else {
      paragraphs.push(above ? joinWrapped(paragraphs.pop()!, above, row, cols) : row.replace(GUTTER, "").trim());
      above = row;
    }
  }
  return paragraphs;
}

/** Rows of what the agent wrote back into its lines: only a row the CLI wrapped
 *  carries on the one above, so a list or code keeps its own. */
function joinLines(rows: string[], cols: number): string {
  const lines: string[] = [];
  let above = "";
  let listed = false;
  for (const row of rows) {
    const text = row.replace(GUTTER, "");
    const starts = startsLine(above, row, cols, listed);
    if (above && text.trim() && !starts && !LISTED.test(text.trim()) && wrapped(above, row, cols)) {
      lines.push(joinWrapped(lines.pop()!, above, row, cols));
      above = row;
      continue;
    }
    if (text.trim()) lines.push(GUTTER.test(row) ? text.trimEnd() : text.trim());
    above = text.trim() ? row : "";
    listed = starts;
  }
  return lines.join("\n").trim();
}

/** The question, and what it is about, of a dialog that asks in its title over what
 *  it asks about, beside a gutter: someone else's artifact, a worktree to remove. */
function splitAskedInTitle(body: string[], cols: number): { question: string; about: string[] } | null {
  const first = body.findIndex(Boolean);
  let end = first;
  while (body[end + 1] && !GUTTER.test(body[end + 1])) end++;
  const title = body.slice(Math.max(first, 0), end + 1).map(withoutHints);
  if (!title[title.length - 1]?.endsWith("?") || GUTTER.test(title[0])) return null;
  if (!GUTTER.test(body.findLast(Boolean)!)) return null;
  return { question: joinRows(title, cols).join(" "), about: joinRows(body.slice(end + 1), cols) };
}

/** Where the question sits in the body. Claude asks last, under the lines about
 *  what it asks — which can hold a "?" of their own, as a fetch's prompt does,
 *  or a gutter, as an MCP tool's description does — so a last gutter, or a last
 *  row ending in "?" with the rows the CLI wrapped it from, is the question.
 *  Otherwise the gutter's rows, or else the first row ending in "?" and the
 *  rows above it the CLI wrapped at the edge. */
function questionRows(body: string[], cols: number): [number, number] | null {
  const last = body.findLastIndex(Boolean);
  if (last >= 0 && GUTTER.test(body[last])) {
    let first = last;
    while (first > 0 && GUTTER.test(body[first - 1])) first--;
    return [first, last];
  }
  if (last >= 0 && body[last].endsWith("?")) {
    let first = last;
    while (first > 0 && body[first - 1] && wrapped(body[first - 1], body[first], cols)) first--;
    return [first, last];
  }
  const gutter = body.findIndex((row) => GUTTER.test(row));
  if (gutter >= 0) {
    let end = gutter;
    while (end + 1 < body.length && GUTTER.test(body[end + 1])) end++;
    return [gutter, end];
  }
  const end = body.findIndex((row) => row.endsWith("?"));
  if (end < 0) return null;
  let start = end;
  while (start > 0 && rowWidth(body[start - 1]) >= cols - WRAP_MARGIN) start--;
  return [start, end];
}

/** What a command is for, on one row under its title again where the CLI wrapped it. */
function joinPurpose(rows: string[], cols: number): string[] {
  const title = rows.findIndex(Boolean);
  if (title < 0 || !SHELL_TITLE.test(rows[title].trim()) || !rows[title + 1]) return rows;
  let purpose = rows[title + 1].trim();
  let end = title + 1;
  while (rows[end + 1] && wrapped(rows[end], rows[end + 1], cols)) {
    purpose = joinWrapped(purpose, rows[end], rows[end + 1], cols);
    end++;
  }
  return [...rows.slice(0, title + 1), purpose, ...rows.slice(end + 1)];
}

const withDetails = (question: string, about: string[]): Pick<AgentDialog, "question" | "details" | "more"> => {
  const more = about.slice(MAX_DETAILS);
  return { question, details: about.slice(0, MAX_DETAILS), ...(more.length > 0 && { more }) };
};

export function splitBody(body: string[], cols: number): Pick<AgentDialog, "question" | "details" | "more"> {
  const titled = splitAskedInTitle(body, cols);
  if (titled) return withDetails(titled.question, titled.about);
  const span = questionRows(body, cols);
  const inQuestion = (i: number) => !!span && i >= span[0] && i <= span[1];
  const question = span ? joinLines(body.slice(span[0], span[1] + 1), cols) : "";
  const about = joinPurpose(
    body.map((row, i) => (inQuestion(i) ? "" : withoutHints(row).replace(GUTTER, "").trimEnd())),
    cols,
  )
    .filter(Boolean)
    .map((row) => row.trim());
  return withDetails(question, about);
}

/** Which of several prompts waiting this is, as its top row says: "1 of 3". */
export function placeInLine(body: string[]): string | undefined {
  return COUNT_HINT.exec(body.find(Boolean)?.replace(REPORT_HINT, "") ?? "")?.[1];
}

/** What Claude asks under its "Ask" tabs. All of it, when no row of it ends in
 *  "?": "Pick a color for the button." is a question too. */
export function splitAsked(body: string[], cols: number): Pick<AgentDialog, "question" | "details" | "more"> {
  const split = splitBody(body, cols);
  if (split.question) return split;
  return { question: joinLines(body, cols), details: [] };
}

/** A dialog without numbers says what it is in its top row ("Claude wants to
 *  use Calculator"), and about it in the paragraphs under that, where a label
 *  and its value make a line of their own. */
export function splitTitled(body: string[], cols: number): Pick<AgentDialog, "question" | "details" | "more"> {
  const rows = body.flatMap((row) => {
    const parts = row.replace(GUTTER, "").trim().split(GAP);
    return parts.length > 1 ? ["", parts.join(" "), ""] : [row];
  });
  const top = rows.findIndex((row) => !saysNothing(row));
  if (top < 0) return { question: "", details: [] };
  const details = joinRows(rows.slice(top + 1), cols);
  return withDetails(rows[top].replace(GUTTER, "").trim(), details);
}

/** Whether picking `option` says no to what the agent asked: the agent then
 *  waits to hear what to do instead. */
export function refuses(option: AgentDialogOption): boolean {
  return REFUSAL.test(option.label);
}
