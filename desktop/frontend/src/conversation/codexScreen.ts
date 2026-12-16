// Codex's input box, read off its terminal screen. Codex marks the row picked in
// a list as it does the box ("›"), so the hint every panel ends on, what Esc does
// there, is what tells the two apart.

const PANEL_HINT = /\besc (?:to )?(?:go )?(?:back|close|cancel|exit)\b/i;
const HINT_ROWS = 2;
const INPUT = /^›(?:\s|$)/;

/** What Codex's input box shows: its text, or the placeholder while it's empty.
 *  Null while a panel is up in its place. */
export function codexInput(rows: string[]): string | null {
  const drawn = rows.filter((row) => row.trim());
  if (drawn.slice(-HINT_ROWS).some((row) => PANEL_HINT.test(row))) return null;
  return drawn.findLast((row) => INPUT.test(row))?.slice(1).trim() ?? null;
}
