// Claude Code's question about a host its sandbox kept a command from (2.1.353).
// It is drawn in the transcript under the command's output, not over the
// message box, which still takes messages, so it is no dialog that holds the
// agent (screenDialog) and only what answers questions reads it. It is answered
// with the chords its second row names:
//   ╭ Allow example.com in the sandbox?
//   ╰ ctrl+x y always · ctrl+x o this session · ctrl+x d deny · Learn more
// Once answered, both rows give way to what was decided.
import type { AgentDialog, AgentDialogOption } from "./agentDialog";
import { capitalized } from "./speech";

const ASKS = /^\s*╭\s+(\S.*\?)\s*$/;
const KEYS = /^\s*╰\s+(\S.*?)\s*$/;
const CHORD = /^ctrl\+([a-z]) ([a-z]) (\S.*)$/i;

const control = (letter: string) => String.fromCharCode(letter.toLowerCase().charCodeAt(0) - 96);

/** The last such question still open on screen, its chords as its options. */
export function readSandboxAsk(lines: string[]): AgentDialog | null {
  for (let i = lines.length - 2; i >= 0; i--) {
    const asks = ASKS.exec(lines[i]);
    const keys = asks && KEYS.exec(lines[i + 1]);
    if (!keys) continue;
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
    return options.length > 1 ? { question: asks[1], details: [], options } : null;
  }
  return null;
}
