import type { IBuffer } from "@xterm/xterm";
import { isCommand, MAX_COMMAND_CHARS, startsCommand } from "./commandDetect";
import { appendRow, EDGE_SLACK, type LineWindow, readLineWindow, wordWrapped } from "./lineWindow";
import { ShellReader } from "./shellReader";

// A line's indent, a list or reply bullet, and a `$ ` prompt in front of it.
const GUTTER = /^(\s*(?:[⏺•●◦▪*-]\s+)?)(\$\s+)?/;
// A command's row ending like this says itself that it goes on.
const CARRIES_ON = /(?:[\\|]|&&)$/;
// What an argument of its own opens with more often than the rest of a cut one.
const OWN_WORD = /^[-'"&|<>;$]/;
// How many rows a command is followed over, and looked for above a row.
const MAX_ROWS = 100;

/** A command and the rows it takes up. */
export interface CommandBlock {
  /** Null when what's on screen doesn't settle where the command ends. */
  command: string | null;
  prompted: boolean;
  /** The command's first line, and the part of its text that is the command. */
  line: LineWindow;
  from: number;
  to: number;
  /** The last row it takes up. */
  end: number;
}

function gutterOf(text: string) {
  const [all, lead, prompt] = GUTTER.exec(text)!;
  return { lead: lead.length, from: all.length, prompted: !!prompt };
}

const indentOf = (text: string) => text.length - text.trimStart().length;
const lastRow = (win: LineWindow, top: number) => win.y.at(-1) ?? top;

// Whether an agent wrapped `a` onto `b`. It leaves a real newline, so the signs
// are a row with no room for the next word and a next row that is indented, as
// a command's own output filling the screen isn't.
function wraps(a: LineWindow, b: LineWindow, cols: number): boolean {
  const start = a.x[gutterOf(a.text).lead];
  const indent = indentOf(b.text);
  if (start === undefined || indent === 0 || indent > start + 1) return false;
  const { from, prompted } = gutterOf(b.text);
  if (prompted || CARRIES_ON.test(a.text)) return false;
  if (a.text.endsWith(":") && startsCommand(b.text.slice(from))) return false;
  return wordWrapped(a, b, cols);
}

// A word longer than the row is cut at its edge, with no blank to put back.
function cutMidWord(a: LineWindow, b: LineWindow, cols: number): boolean {
  const last = a.text.length - 1;
  const word = a.text.length - a.text.search(/\S+$/) + (b.text.trimStart().match(/^\S+/)?.[0].length ?? 0);
  return a.x[last] + a.width[last] >= cols - EDGE_SLACK && word > cols - EDGE_SLACK - indentOf(b.text);
}

/** The first row of the line row `index` is on, as the agent wrote it. */
export function lineTop(buffer: IBuffer, index: number, cols: number): number {
  let win = readLineWindow(buffer, index);
  for (let n = 0; n < MAX_ROWS && win.y.length > 0 && win.y[0] > 0; n++) {
    const above = readLineWindow(buffer, win.y[0] - 1);
    if (!wraps(above, win, cols)) break;
    win = above;
  }
  return win.y[0] ?? index;
}

/** The command that starts on row `top`, followed to its end; null when the row
 *  doesn't start one. */
export function readBlock(buffer: IBuffer, top: number, cols: number): CommandBlock | null {
  const head = buffer.getLine(top)?.translateToString(true) ?? "";
  if (!startsCommand(head.slice(gutterOf(head).from))) return null;

  const line = readLineWindow(buffer, top);
  const { lead, from, prompted } = gutterOf(line.text);
  const base = line.x[lead];
  const reader = new ShellReader();
  let settled = true;
  let more = true;
  let win = line;
  let end = top;
  while (more) {
    const first = win === line;
    const start = first ? from : Math.min(indentOf(win.text), base);
    // Left of where the command began, the text has moved on to something else.
    if (!first && reader.glue === "\n" && win.text && start < base) break;
    end = lastRow(win, end + 1);
    for (;;) {
      const next = readLineWindow(buffer, end + 1);
      if (!wraps(win, next, cols)) break;
      const breakMeans = reader.breakAfter(win.text.slice(start));
      if (breakMeans === "exact") {
        // One long line of it, or two? Guessing could change what it does.
        if (next.text.trim() !== reader.heredoc) settled = false;
        break;
      }
      // `npm install` below a full row may be its tail or the next command.
      const own = next.text.slice(gutterOf(next.text).from);
      if (breakMeans === "shell" && isCommand(own, true)) settled = false;
      const cut = cutMidWord(win, next, cols);
      if (cut && OWN_WORD.test(next.text.trimStart())) settled = false;
      appendRow(win, next, indentOf(next.text), !cut);
      end = lastRow(next, end + 1);
      if (win.text.length > MAX_COMMAND_CHARS) return null;
    }
    more = reader.push(win.text.slice(start));
    if (!more) break;
    if (reader.code.length > MAX_COMMAND_CHARS) return null;
    if (end - top >= MAX_ROWS || !buffer.getLine(end + 1) || buffer.getLine(end + 1)!.isWrapped) break;
    win = readLineWindow(buffer, end + 1);
  }

  const command = reader.text.trim();
  if (!isCommand(reader.code.trim(), true)) return null;
  const whole = !more && !reader.dangling;
  const oneLine = win === line && line.text.startsWith(command, from);
  return {
    command: whole && settled ? command : null,
    prompted,
    line,
    from,
    to: oneLine ? from + command.length - 1 : line.text.length - 1,
    // A quote that never closes is more likely stray than a command that long.
    end: whole || reader.heredoc !== null ? end : lastRow(line, top),
  };
}

/** How row `top` sits under the commands above it: `inside` one that runs over
 *  it, or right `after` one. */
export function commandsAbove(buffer: IBuffer, top: number, cols: number): { inside: boolean; after: boolean } {
  let after = false;
  for (let y = top - 1; y >= 0 && top - y <= MAX_ROWS; y--) {
    if (buffer.getLine(y)?.isWrapped) continue;
    const block = readBlock(buffer, y, cols);
    if (!block) continue;
    if (block.end >= top) return { inside: true, after: false };
    if (block.end === top - 1) after = true;
  }
  return { inside: false, after };
}
