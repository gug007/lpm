import { sendTerminalInput } from "../terminal-io";
import { screenRows, sleep, until } from "./agentScreen";
import { agentInput } from "./rewindScreen";

const ESC = "\x1b";
// Esc twice empties Claude's input box; Ctrl+C would too, but arms quitting.
const SECOND_ESC_MS = 100;
export const EMPTIES_MS = 1000;

/** Empties Claude's input box, where /rewind would be typed after what it holds;
 *  returns its first row. */
export async function emptyInput(terminalId: string): Promise<string | null> {
  const rows = () => screenRows(terminalId);
  const held = agentInput(rows());
  if (held === null) return null;
  await sendTerminalInput(terminalId, ESC);
  await sleep(SECOND_ESC_MS);
  await sendTerminalInput(terminalId, ESC);
  if (!(await until(() => agentInput(rows()) === null, EMPTIES_MS))) {
    throw new Error("Claude's input still holds text. Check the terminal.");
  }
  return held;
}
