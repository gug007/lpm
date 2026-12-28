// Claude Code's question about something its sandbox kept a command from: a host
// (2.1.353), or a folder (2.1.354). It is drawn in the transcript under the command's
// output, not over the message box, which still takes messages, so it is no dialog
// that holds the agent (screenDialog) and only what answers questions reads it. It is
// answered with the chords its last row names:
//   ╭ Allow /srv/notes in the sandbox? Sandboxed commands
//   │ could then read it
//   ╰ ctrl+x o this session · ctrl+x d deny · Learn more
// Once answered, its rows give way to what was decided. The twin of
// agent_dialog_sandbox.rs.
import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import { joinWrapped } from "./agentDialogWrap";
import { capitalized } from "./speech";

const TOP = /^\s*╭\s+(\S.*?)\s*$/;
const ROW = /^\s*│\s+\S/;
const KEYS = /^\s*╰\s+(\S.*?)\s*$/;
const CHORD = /^ctrl\+([a-z]) ([a-z]) (\S.*)$/i;
// What it asks, and what saying yes means.
const ASKS = /^(.+?\?)(?:\s+(\S.*))?$/;
const MAX_ROWS = 8;

const control = (letter: string) => String.fromCharCode(letter.toLowerCase().charCodeAt(0) - 96);

/** What the question whose keys are on the row `end` says, its rows joined back. */
function readAsked(lines: string[], end: number, cols: number): RegExpExecArray | null {
  let top = end - 1;
  while (top > 0 && end - top < MAX_ROWS && ROW.test(lines[top])) top--;
  let said = top >= 0 && TOP.exec(lines[top])?.[1];
  if (!said) return null;
  for (let i = top + 1; i < end; i++) said = joinWrapped(said, lines[i - 1], lines[i], cols);
  return ASKS.exec(said);
}

/** The last such question still open on a screen `cols` wide, its chords as its options. */
export function readSandboxAsk(lines: string[], cols: number): AgentDialog | null {
  for (let i = lines.length - 1; i > 0; i--) {
    const keys = KEYS.exec(lines[i]);
    const asked = keys && readAsked(lines, i, cols);
    if (!asked) continue;
    const chords = keys[1].split(" · ").flatMap((part) => {
      const chord = CHORD.exec(part.trim());
      return chord ? [chord] : [];
    });
    const options = chords.map(
      ([, mod, key, label], n): AgentDialogOption => ({
        key: String(n + 1),
        label: capitalized(label),
        description: "",
        selected: false,
        typed: false,
        press: control(mod) + key,
      }),
    );
    return options.length > 1 ? { question: asked[1], details: asked[2] ? [asked[2]] : [], options } : null;
  }
  return null;
}

/** Whether `dialog` is one of these: each of its answers is a chord. */
export const isSandboxAsk = (dialog: AgentDialog): boolean =>
  dialog.options.length > 0 && dialog.options.every((option) => option.press !== undefined && /^[\x01-\x1a]\S$/.test(option.press));
