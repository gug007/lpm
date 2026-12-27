import type { IDisposable, IMarker, Terminal } from "@xterm/xterm";
import { detectAICLI } from "../../slashCommands";
import { rowsBetween } from "./screenText";

export interface CommandOutput {
  command: string;
  code: number;
  output: string;
}

interface Run {
  command: string;
  start?: IMarker;
  end?: IMarker;
  code?: number;
  // The screen was cleared while it ran, by the program itself.
  cleared: boolean;
}

const runs = new WeakMap<Terminal, Run>();

// Follows the shell's own marks through a terminal (shellwrap.rs writes them
// around each command), so what the last one printed can be read back.
export function followCommands(term: Terminal): IDisposable {
  const marks = [
    term.parser.registerOscHandler(7703, (command) => {
      const last = runs.get(term);
      last?.start?.dispose();
      last?.end?.dispose();
      runs.set(term, { command: command.trim(), start: term.registerMarker(0), cleared: false });
      return false;
    }),
    term.parser.registerOscHandler(7704, (code) => {
      const run = runs.get(term);
      if (!run || run.code !== undefined) return false;
      run.code = Number.parseInt(code, 10) || 0;
      // A last line left open keeps the prompt from starting on a row of its own.
      run.end = term.registerMarker(term.buffer.active.cursorX > 0 ? 1 : 0);
      return false;
    }),
    term.parser.registerCsiHandler({ final: "J" }, ([mode]) => {
      const run = runs.get(term);
      if (run && run.code === undefined && (mode === 2 || mode === 3)) run.cleared = true;
      return false;
    }),
  ];
  return { dispose: () => marks.forEach((m) => m.dispose()) };
}

const alive = (marker: IMarker | undefined) => !!marker && !marker.isDisposed && marker.line >= 0;

// The last command a terminal's shell finished and up to `maxLines` rows of
// what it printed, the last ones. Null while a command runs, for an agent, and
// for a shell that doesn't name its commands.
export function lastCommandOutput(term: Terminal, maxLines: number): CommandOutput | null {
  const run = runs.get(term);
  if (!run?.command || run.code === undefined || !alive(run.end) || detectAICLI(run.command)) return null;
  const end = run.end!.line;
  // With its start gone, what is left begins at the top of the screen it cleared,
  // or of all that is still kept.
  const start = alive(run.start) ? run.start!.line : run.cleared ? Math.min(end, term.buffer.normal.baseY) : 0;
  const output = rowsBetween(term, Math.max(start, end - maxLines), end);
  // `clear` itself: there is nothing of it to read back.
  if (run.cleared && !output.trim()) return null;
  return { command: run.command, code: run.code, output };
}
