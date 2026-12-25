import { queryTokens } from "./palette/match";
import type { MemorySession } from "./types";

// Below this the whole list is on screen at once, so a search field would cost
// a row and save nothing.
export const MEMORY_SEARCH_FROM = 4;

/** Whether every word of `query` is somewhere in `texts`. */
export function memoryMatches(query: string, ...texts: (string | undefined)[]): boolean {
  const all = texts.join("\n").toLowerCase();
  return queryTokens(query).every((word) => all.includes(word));
}

/** The first line under "## Goal": what the work is about, far more telling
 *  than the session's id. */
export function goalOf(content: string): string {
  const lines = content.split("\n");
  const start = lines.findIndex((l) => /^##\s+Goal\b/i.test(l.trim()));
  if (start < 0) return "";
  for (let i = start + 1; i < lines.length; i++) {
    const t = lines[i].trim();
    if (t.startsWith("##")) break;
    if (t) return t;
  }
  return "";
}

export interface MemoryRow {
  session: MemorySession;
  // Its goal, or its id where that says more than the title.
  subtitle: string;
  // Where the words are that neither the title nor the subtitle shows.
  found: string;
}

const MARKS = /^(?:[#>*+-]+|\d+\.)\s+|\*\*|`/g;
// How much of a line fits in a row, and how far into it a word is still in sight.
const ROW_CHARS = 100;
const BEFORE = 48;

function foundIn({ name, content }: MemorySession, shown: string, query: string): string {
  const missing = queryTokens(query).filter((word) => !shown.toLowerCase().includes(word));
  if (missing.length === 0) return "";
  const held = (line: string) => missing.filter((word) => line.toLowerCase().includes(word)).length;
  let best = "";
  for (const line of content.split("\n")) if (held(line) > held(best)) best = line;
  const line = best.trim().replace(MARKS, "") || name;
  const at = Math.min(...missing.map((word) => line.toLowerCase().indexOf(word)).filter((i) => i >= 0));
  if (!(at > BEFORE) || !Number.isFinite(at)) return line;
  return `…${line.slice(Math.max(line.lastIndexOf(" ", at - BEFORE / 2) + 1, at - BEFORE))}`;
}

/** The sessions `query` finds by title, id, goal or text, in the order given. */
export function memoryRows(sessions: MemorySession[], query: string): MemoryRow[] {
  return sessions
    .filter((s) => memoryMatches(query, s.name, s.title, s.content))
    .map((session) => {
      const subtitle = goalOf(session.content) || (session.name !== session.title ? session.name : "");
      return { session, subtitle, found: foundIn(session, `${session.title}\n${subtitle.slice(0, ROW_CHARS)}`, query) };
    });
}
