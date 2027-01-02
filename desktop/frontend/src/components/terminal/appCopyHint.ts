import type { Terminal } from "@xterm/xterm";

// While its selection is active, a mouse-owning agent advertises how to lift it
// in its status row. Claude Code's form depends on its copyOnSelect setting:
// with it off, " · ctrl+c to copy" (Ctrl+C copies the selection); with it on, it
// has already copied the selection at mouseup and the row instead reads
// "shift+click to native select" (or "option+click …" on some configs). Codex
// swaps its bottom row for "⌃c copy · enter copy & follow · esc clear" — "⌃c"
// on macOS, "^c" on Linux.
// Any of these proves the app's selection is still alive, and Ctrl+C is safe to
// send while it is: the app consumes it — copying, or clearing a selection it
// already copied — so it never lands as an interrupt. Requiring one of these
// rows (and only in the last drawn rows where the status line lives) means
// transcript prose merely mentioning a chord can't authorize a Ctrl+C. The
// status row is near the last non-blank row: Claude draws inline (blank screen
// below its chrome) in short sessions and bottom-anchored in full ones, so fixed
// bottom offsets miss it.
const APP_COPY_HINT_RE =
  /·\s*ctrl\+c to copy|(?:shift|option)\+click to native select|(?:^|·)\s*(?:\^|⌃|ctrl\s*\+\s*)c copy(?:\s|$)/i;
const APP_COPY_HINT_ROWS = 3;

// What OpenCode draws under its message box. It names no chord while text is
// selected, so this only tells that it's the program on screen.
const OPENCODE_RE = /(?:^|\s)ctrl\+p commands(?:\s|$)/;

type Screen = Pick<Terminal, "buffer" | "rows">;

function lastRowsShow(term: Screen, pattern: RegExp): boolean {
  const buf = term.buffer.active;
  const end = Math.min(buf.viewportY + term.rows, buf.length);
  let checked = 0;
  for (let y = end - 1; y >= buf.viewportY && checked < APP_COPY_HINT_ROWS; y--) {
    const line = buf.getLine(y);
    if (!line) continue;
    const text = line.translateToString(true);
    if (!/\S/.test(text)) continue;
    checked++;
    if (pattern.test(text)) return true;
  }
  return false;
}

export const viewportShowsAppCopyHint = (term: Screen): boolean => lastRowsShow(term, APP_COPY_HINT_RE);

export const viewportShowsOpenCode = (term: Screen): boolean => lastRowsShow(term, OPENCODE_RE);
