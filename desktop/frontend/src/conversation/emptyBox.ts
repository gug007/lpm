import { sendTerminalInput } from "../terminal-io";
import { heldInput, screenRows, sleep, until } from "./agentScreen";

// Esc twice empties Claude's input box while it holds text. Ctrl+C would too,
// but it also arms quitting: one more and Claude exits.
const ESC = "\x1b";
const SECOND_ESC_MS = 100;
const EMPTIES_MS = 500;
// In vim mode Esc leaves the text where it is. There Ctrl+U clears a row at a time
// while words are typed, and all but its last letter otherwise.
const TYPING = /^\s*-- INSERT --/;
const CLEARS_TYPING = "\x15".repeat(16);
const CLEARS = "\x15\x0b".repeat(8);
const CLEARS_MS = 1500;
const DRAWS_MS = 200;

/** Empties Claude's input box while what it holds, its first row, is still `ours`. */
export async function emptyBox(terminalId: string, ours: (row: string) => boolean): Promise<void> {
  const emptied = () => {
    const row = heldInput(terminalId);
    return row === null || !ours(row);
  };
  const typing = screenRows(terminalId).some((row) => TYPING.test(row));
  if (!typing) {
    await sendTerminalInput(terminalId, ESC);
    await sleep(SECOND_ESC_MS);
    await sendTerminalInput(terminalId, ESC);
    if (await until(emptied, EMPTIES_MS)) return;
  }
  const end = Date.now() + CLEARS_MS;
  while (!emptied() && Date.now() < end) {
    await sendTerminalInput(terminalId, typing ? CLEARS_TYPING : CLEARS);
    await until(emptied, DRAWS_MS);
  }
}
