import type { DiffRow } from "./components/diffRows";

// Claude's own titles over a file it wants to change, and its question under one
// whose title scrolled out of the rows read.
const TITLE = /^(Edit|Create|Overwrite) file$/i;
const ASKS = /^Do you want to (make this edit to|create|overwrite) (?:(.+)\?$)?/i;
// An edit's line: its number, then − or + when it changed. A new file's has no mark.
const MARKED = /^(\d+) ([-−+ ])(.*)$/;
const PLAIN = /^(\d+)(?: (.*))?$/;
const NUMBERED = /^\d+(?: |$)/;

export interface DialogCode {
  path: string;
  rows: DiffRow[];
  /** A new file's lines, shown whole rather than as a change. */
  whole: boolean;
  /** What the dialog says under them. */
  after: string[];
}

/** What Claude's question asks to do to a file, null when it's about none. */
export function fileAsked(question: string): "edit" | "create" | "overwrite" | null {
  const asked = ASKS.exec(question)?.[1].toLowerCase();
  if (!asked) return null;
  return asked === "create" || asked === "overwrite" ? asked : "edit";
}

/** Its lines as text, a gap between them empty. */
export const dialogCodeText = (code: DialogCode): string =>
  code.rows.map((row) => (row.kind === "code" ? row.text : "")).join("\n");

/** The code a dialog shows, as Claude draws an edit or a new file: under its
 *  title ("Edit file") and path, each line with its number, a changed one marked
 *  − or +. A removed line has its number from before, the others from after. */
export function readDialogCode(lines: string[], question: string): DialogCode | null {
  const top = lines.findIndex((line) => TITLE.test(line));
  const first = lines.findIndex((line, i) => i > top && NUMBERED.test(line));
  if (first < 0) return null;
  const asks = ASKS.exec(question);
  const kind = top >= 0 ? TITLE.exec(lines[top])![1] : asks?.[1];
  const path = (top >= 0 ? lines.slice(top + 1, first).join("") : "") || asks?.[2];
  if (!kind || !path) return null;
  const whole = /^create$/i.test(kind);
  const rows: DiffRow[] = [];
  let last = first;
  let next: number | null = null;
  for (let i = first; i < lines.length; i++) {
    if (!NUMBERED.test(lines[i])) continue;
    // The lines between two numbered ones are a long line's rest, wrapped.
    for (const rest of lines.slice(last + 1, i)) {
      const above = rows[rows.length - 1];
      if (above?.kind === "code") rows.push({ kind: "code", type: above.type, text: rest, oldNo: null, newNo: null });
    }
    const row = whole ? plainRow(lines[i]) : markedRow(lines[i]);
    if (!row) return null;
    if (row.type !== "del" && next !== null && row.newNo! > next) rows.push({ kind: "hunk", line: row.newNo!, section: "" });
    if (row.type !== "del") next = row.newNo! + 1;
    rows.push(row);
    last = i;
  }
  return { path, rows, whole, after: lines.slice(last + 1) };
}

function markedRow(line: string): Extract<DiffRow, { kind: "code" }> | null {
  if (/^\d+$/.test(line)) return { kind: "code", type: "ctx", text: "", oldNo: null, newNo: Number(line) };
  const marked = MARKED.exec(line);
  if (!marked) return null;
  const no = Number(marked[1]);
  const type = marked[2] === "+" ? "add" : marked[2] === " " ? "ctx" : "del";
  return type === "del"
    ? { kind: "code", type, text: marked[3], oldNo: no, newNo: null }
    : { kind: "code", type, text: marked[3], oldNo: null, newNo: no };
}

function plainRow(line: string): Extract<DiffRow, { kind: "code" }> | null {
  const plain = PLAIN.exec(line);
  return plain ? { kind: "code", type: "ctx", text: plain[2] ?? "", oldNo: null, newNo: Number(plain[1]) } : null;
}
