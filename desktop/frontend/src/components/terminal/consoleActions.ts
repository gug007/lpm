import type { IBuffer, IBufferLine, Terminal } from "@xterm/xterm";
import { toast } from "../../notifications/toast";
import { SaveTextFile, SetClipboardText } from "../../../bridge/commands";
import { lastCommandOutput, quotedOutput } from "./commandOutput";
import { ownCols } from "./sidePanel";

/** The rows the terminal's screen shows now, without a panel the agent draws beside
 *  them. */
export function screenLines(term: Terminal, cols = ownCols(term)): string[] {
  const top = term.buffer.active.baseY;
  if (cols === term.cols) return bufferLines(term, top, top + term.rows);
  return bufferLines(term, top, top + term.rows, (line) => line.translateToString(true, 0, cols).trimEnd());
}

// Rows `from` to `to` of the buffer (the active one unless told), with lines
// the terminal only wrapped to fit joined back into one. `read` gives a row's
// text.
export function bufferLines(
  term: Terminal,
  from = 0,
  to = term.buffer.active.length,
  read: (line: IBufferLine, y: number) => string = (line) => line.translateToString(true),
  buf: IBuffer = term.buffer.active,
): string[] {
  const lines: string[] = [];
  for (let i = from; i < to; i++) {
    const line = buf.getLine(i);
    const text = line ? read(line, i) : "";
    if (line?.isWrapped && lines.length > 0) lines[lines.length - 1] += text;
    else lines.push(text);
  }
  return lines;
}

export function bufferToPlainText(term: Terminal): string {
  const lines = bufferLines(term);
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}

// An active console filter (the FilterMirror). When present, copy/save operate
// on the filtered lines the user is actually looking at, not the full buffer.
export interface ConsoleFilter {
  isActive(): boolean;
  getFilteredText(): string;
}

function consoleText(term: Terminal, filter?: ConsoleFilter | null): string {
  return filter?.isActive() ? filter.getFilteredText() : bufferToPlainText(term);
}

export async function copyConsole(
  term: Terminal,
  filter?: ConsoleFilter | null,
): Promise<void> {
  const text = consoleText(term, filter);
  if (!text) return;
  try {
    await SetClipboardText(text);
    toast.success("Console copied");
  } catch {
    toast.error("Failed to copy console");
  }
}

export async function copyLastOutput(term: Terminal): Promise<void> {
  const last = lastCommandOutput(term);
  if (!last) return;
  try {
    await SetClipboardText(quotedOutput(last));
    toast.success("Output copied");
  } catch {
    toast.error("Failed to copy output");
  }
}

export async function saveConsole(
  term: Terminal,
  filter?: ConsoleFilter | null,
): Promise<void> {
  const text = consoleText(term, filter);
  const name = `console-${Date.now()}.log`;
  try {
    const saved = await SaveTextFile(name, text);
    if (saved) toast.success("Console saved");
  } catch {
    toast.error("Failed to save console");
  }
}
