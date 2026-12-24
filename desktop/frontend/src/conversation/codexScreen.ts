// Codex's input box, read off its terminal screen. Codex marks the row picked in
// a list as it does the box ("›"), so the hint every panel ends on, what Esc does
// there, is what tells the two apart.

const PANEL_HINT = /\besc (?:to )?(?:go )?(?:back|close|cancel|exit)\b/i;
const HINT_ROWS = 2;
const INPUT = /^›(?:\s|$)/;
// The box's first row, with "!" for the marker in shell mode.
const BOX = /^[›!](?:\s|$)/;
// Codex shows this under an empty box only.
const EMPTY_HINT = /\? for shortcuts/;

/** What Codex's input box shows: its text, or the placeholder while it's empty.
 *  Null while a panel is up in its place. */
export function codexInput(rows: string[]): string | null {
  const drawn = rows.filter((row) => row.trim());
  if (drawn.slice(-HINT_ROWS).some((row) => PANEL_HINT.test(row))) return null;
  return drawn.findLast((row) => INPUT.test(row))?.slice(1).trim() ?? null;
}

/** The first row of Codex's input box with what's typed there, bare of its
 *  placeholder, null while a panel is up in its place. `typed` are the rows of
 *  `drawn` without what's faint. */
export function codexBox(drawn: string[], typed: string[]): string | null {
  const at = drawn.findLastIndex((row) => BOX.test(row));
  if (at < 0 || drawn.filter((row) => row.trim()).slice(-HINT_ROWS).some((row) => PANEL_HINT.test(row))) return null;
  if (drawn.slice(at + 1).some((row) => EMPTY_HINT.test(row))) return drawn[at][0];
  return (typed[at] ?? "").trimEnd() || drawn[at][0];
}
