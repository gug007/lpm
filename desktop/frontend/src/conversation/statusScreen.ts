// Claude Code's /status, read off its terminal screen: tabs, a blank row, then
// "Label:   value" rows in groups, with values too long for the width wrapped
// under themselves. A short terminal shows part of it, with ↑/↓ at the edge,
// and the "Esc to close" line only at the end. The phone's twin is
// src-tauri/src/agent_status_screen.rs.

export interface StatusRow {
  /** Empty for a line with no label, such as a warning. */
  label: string;
  value: string;
}

export interface StatusGroup {
  title?: string;
  rows: StatusRow[];
}

/** What the screen shows of the panel. */
export interface StatusWindow {
  body: string[];
  /** The panel's last line is on screen. */
  end: boolean;
}

const TABS = /^\s*(?:Settings\s+)?Status\s{2,}Config\s{2,}Usage\b/;
const CLOSE = /Esc to close\s*$/i;
const SCROLLS = /\s+[↑↓]\s*$/;
const DIAGNOSTICS = /^\s*System diagnostics\b/;
const LABELED = /^ {2}(\S[^:]*?):( {2,})(\S.*)$/;

export function statusWindow(rows: string[]): StatusWindow | null {
  const at = rows.findLastIndex((row) => TABS.test(row));
  if (at < 0) return null;
  const below = rows.slice(at + 2);
  const close = below.findIndex((row) => CLOSE.test(row));
  const shown = close < 0 ? below : below.slice(0, close);
  return { body: shown.map((row) => row.replace(SCROLLS, "").trimEnd()), end: close >= 0 };
}

/** Whether the window shows the Status tab's rows yet. */
export const showsStatus = (window: StatusWindow): boolean => window.body.some((row) => LABELED.test(row));

/** Whether it shows what Claude found wrong with its own setup. */
export const showsDiagnostics = (window: StatusWindow): boolean => window.body.some((row) => DIAGNOSTICS.test(row));

/** What `next` shows below `last`, the window before it scrolled. */
export function scrolledIn(last: string[], next: string[]): string[] {
  for (let k = Math.min(last.length, next.length); k > 0; k--) {
    if (last.slice(last.length - k).every((row, i) => row === next[i])) return next.slice(k);
  }
  return next;
}

/** The panel's rows in groups, wrapped values joined again. `cols` is the
 *  terminal's width: a word too long for the room is cut at its edge. */
export function statusGroups(rows: string[], cols: number): StatusGroup[] {
  const edge = cols - 2;
  const groups: StatusGroup[] = [];
  let group: StatusGroup | null = null;
  let last: { row: string; indent: number; into: StatusRow } | null = null;
  for (const row of rows) {
    if (!row.trim()) {
      group = null;
      last = null;
      continue;
    }
    const indent = row.length - row.trimStart().length;
    const piece = row.trim();
    if (last && indent > last.indent) {
      last.into.value += cut(last.row, piece, edge, edge - indent) ? piece : ` ${piece}`;
      last.row = row;
      continue;
    }
    if (!group) {
      group = { rows: [] };
      groups.push(group);
    }
    const labeled = LABELED.exec(row);
    const into = labeled ? { label: labeled[1], value: labeled[3] } : { label: "", value: piece };
    group.rows.push(into);
    last = { row, indent, into };
  }
  for (const g of groups) {
    if (g.rows.length > 1 && !g.rows[0].label) g.title = g.rows.shift()?.value;
  }
  return groups;
}

// Words that fit go down whole; only one longer than the room is cut, at the edge.
function cut(above: string, piece: string, edge: number, room: number): boolean {
  if (above.length < edge) return false;
  const end = /\S+$/.exec(above)?.[0] ?? "";
  const start = /^\S+/.exec(piece)?.[0] ?? "";
  return end.length + start.length > room;
}
