import { DIFF_META_PREFIXES } from "../highlight";

export type DiffLineType = "add" | "del" | "ctx";

export type DiffRow =
  | { kind: "hunk"; line: number; section: string }
  | { kind: "note"; text: string }
  | { kind: "code"; type: DiffLineType; text: string; oldNo: number | null; newNo: number | null };

const MODE = /^(old|new) mode \d{3}(\d{3})$/;
const HUNK_HEADER = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/;

// A unified diff as rows with both sides' line numbers. A hunk is read for as
// many lines as its header counts, so a context line that lost its leading
// space to trimmed output still lands on the right numbers.
export function parseDiffRows(diff: string): DiffRow[] {
  const rows: DiffRow[] = [];
  let oldNo = 0;
  let newNo = 0;
  let oldLeft = 0;
  let newLeft = 0;
  let oldMode = "";
  for (const line of diff.split("\n")) {
    const header = HUNK_HEADER.exec(line);
    if (header) {
      oldNo = Number(header[1]);
      oldLeft = header[2] === undefined ? 1 : Number(header[2]);
      newNo = Number(header[3]);
      newLeft = header[4] === undefined ? 1 : Number(header[4]);
      rows.push({ kind: "hunk", line: newNo || oldNo, section: header[5].trim() });
      continue;
    }
    if (oldLeft <= 0 && newLeft <= 0) {
      const mode = MODE.exec(line);
      if (mode?.[1] === "old") oldMode = mode[2];
      else if (mode) rows.push({ kind: "note", text: `Permissions changed from ${oldMode} to ${mode[2]}` });
      if (line && !DIFF_META_PREFIXES.some((p) => line.startsWith(p))) {
        rows.push({ kind: "note", text: line });
      }
      continue;
    }
    if (line.startsWith("\\")) continue;
    if (line.startsWith("+")) {
      rows.push({ kind: "code", type: "add", text: line.slice(1), oldNo: null, newNo: newNo++ });
      newLeft--;
    } else if (line.startsWith("-")) {
      rows.push({ kind: "code", type: "del", text: line.slice(1), oldNo: oldNo++, newNo: null });
      oldLeft--;
    } else {
      rows.push({ kind: "code", type: "ctx", text: line.slice(1), oldNo: oldNo++, newNo: newNo++ });
      oldLeft--;
      newLeft--;
    }
  }
  return rows;
}

/** The line of the file a diff first changes, on either side of it: 0 for one
 *  without line numbers, and for a file that's new. */
export function firstChangedLine(rows: DiffRow[]): number {
  const code = rows.filter((row) => row.kind === "code");
  const first = code.find((row) => row.type !== "ctx");
  if (!first) return 0;
  const line = first.newNo ?? first.oldNo ?? 0;
  return line <= 1 && code.every((row) => row.type === "add") ? 0 : line;
}

/** A file's lines as unchanged rows numbered from 1, to show it whole. */
export function fileRows(text: string): DiffRow[] {
  return text.split("\n").map((line, i) => ({ kind: "code", type: "ctx", text: line, oldNo: null, newNo: i + 1 }));
}

export function hunkLabel(row: { line: number; section: string }): string {
  return row.section ? `⋯ line ${row.line} · ${row.section}` : `⋯ line ${row.line}`;
}

// Digits the widest line number needs, for a gutter that doesn't jump.
export function gutterDigits(rows: DiffRow[]): number {
  let max = 0;
  for (const r of rows) {
    if (r.kind === "code") max = Math.max(max, r.oldNo ?? 0, r.newNo ?? 0);
  }
  return Math.max(String(max).length, 2);
}

const TAB_CHARS = 8;

/** The most characters any row takes, its line numbers, marker and padding
 *  included. */
export function longestRowChars(rows: DiffRow[]): number {
  let max = 0;
  for (const r of rows) {
    if (r.kind === "hunk") continue;
    const tabs = r.text.includes("\t") ? r.text.split("\t").length - 1 : 0;
    max = Math.max(max, r.text.length + tabs * (TAB_CHARS - 1));
  }
  return max + 2 * gutterDigits(rows) + 6;
}
