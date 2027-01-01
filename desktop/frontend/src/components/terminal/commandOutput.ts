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
  // How long it ran; unknown for one read back from the scrollback.
  ms?: number;
  // The screen was cleared while it ran, by the program itself.
  cleared: boolean;
}

// How a finished command ended, as the shell's computer timed it.
type Finished = { command: string; code: number; ms: number; at: number };

// Older commands than these have most likely left the scrollback.
const KEPT_RUNS = 200;

interface Followed {
  runs: Run[];
  lastFinished: () => Finished | undefined;
  // The end already given to a run, so a command run twice isn't timed twice.
  timedAt: number;
}

const followed = new WeakMap<Terminal, Followed>();
const lastRun = (term: Terminal) => followed.get(term)?.runs.at(-1);

// The shell's computer says how long a command took apart from the output, and
// either can get here first. So it's looked up when wanted, and before the next
// command starts.
function timeLast(f: Followed) {
  const run = f.runs.at(-1);
  if (!run || run.code === undefined || run.ms !== undefined) return;
  const last = f.lastFinished();
  if (!last || last.at === f.timedAt || last.command.trim() !== run.command || last.code !== run.code) return;
  run.ms = last.ms;
  f.timedAt = last.at;
}

const alive = (marker: IMarker | undefined) => !!marker && !marker.isDisposed && marker.line >= 0;

const forget = (run: Run) => {
  run.start?.dispose();
  run.end?.dispose();
};

// Follows the shell's own marks through a terminal (shellwrap.rs writes them
// around each command), so what the last one printed can be read back, and the
// output on screen traced to its command.
export function followCommands(term: Terminal, lastFinished: () => Finished | undefined = () => undefined): IDisposable {
  const f: Followed = { runs: [], lastFinished, timedAt: lastFinished()?.at ?? 0 };
  followed.set(term, f);
  const marks = [
    term.parser.registerOscHandler(7703, (command) => {
      timeLast(f);
      f.runs.push({ command: command.trim(), start: term.registerMarker(0), cleared: false });
      // What has left the scrollback altogether has nothing to show any more.
      f.runs = f.runs.filter((run) => run.code === undefined || alive(run.end));
      if (f.runs.length > KEPT_RUNS) forget(f.runs.shift()!);
      return false;
    }),
    term.parser.registerOscHandler(7704, (code) => {
      const run = lastRun(term);
      if (!run || run.code !== undefined) return false;
      run.code = Number.parseInt(code, 10) || 0;
      // A last line left open keeps the prompt from starting on a row of its own.
      run.end = term.registerMarker(term.buffer.active.cursorX > 0 ? 1 : 0);
      return false;
    }),
    term.parser.registerCsiHandler({ final: "J" }, ([mode]) => {
      const run = lastRun(term);
      if (run && run.code === undefined && (mode === 2 || mode === 3)) run.cleared = true;
      return false;
    }),
  ];
  return { dispose: () => marks.forEach((m) => m.dispose()) };
}

/** A command and what it printed, as it would be pasted for someone to read. */
export const quotedOutput = ({ command, output }: CommandOutput) => `$ ${command}\n${output}`.trimEnd();

// The last command a terminal's shell finished and up to `maxLines` rows of
// what it printed, the last ones, or all it still keeps. Null while a command runs, for an agent, and
// for a shell that doesn't name its commands.
export function lastCommandOutput(term: Terminal, maxLines = Infinity): CommandOutput | null {
  const run = lastRun(term);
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

/** The command whose output is at the top of what a terminal shows, while its
 *  own line is out of view above. */
export interface CommandAbove {
  command: string;
  // Unset while it still runs.
  code?: number;
  ms?: number;
  // The row its line is on, or the first one kept once that is gone.
  line: number;
}

// The row a command was typed on: the one before its first row of output, or
// further up when it took several.
function typedAt(term: Terminal, run: Run): number {
  if (!alive(run.start)) return -1;
  let line = run.start!.line - 1;
  while (line > 0 && term.buffer.normal.getLine(line)?.isWrapped) line--;
  return line;
}

// Null at the bottom of the output, in a full-screen program, for an agent, and
// for a shell that doesn't name its commands.
export function commandAbove(term: Terminal): CommandAbove | null {
  const f = followed.get(term);
  const { active, normal } = term.buffer;
  if (!f || active.type !== "normal" || normal.viewportY >= normal.baseY) return null;
  const top = normal.viewportY;
  timeLast(f);
  for (let i = f.runs.length - 1; i >= 0; i--) {
    const run = f.runs[i];
    const line = typedAt(term, run);
    if (line === top) return null;
    // One a later command followed isn't running, whatever became of its end.
    const over = run.code !== undefined || i < f.runs.length - 1;
    if (line > top || (line < 0 && over && !alive(run.end))) continue;
    if (run.code !== undefined && top >= run.end!.line) return null;
    if (!run.command || detectAICLI(run.command)) return null;
    return { command: run.command, code: run.code, ms: run.ms, line: Math.max(0, line) };
  }
  return null;
}
