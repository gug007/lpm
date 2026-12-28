import { heldInput } from "./agentScreen";
import { emptyBox } from "./emptyBox";

export const EMPTIES_MS = 1000;

/** Empties Claude's input box, where /rewind would be typed after what it holds;
 *  returns its first row. */
export async function emptyInput(terminalId: string): Promise<string | null> {
  const held = heldInput(terminalId);
  if (held === null) return null;
  await emptyBox(terminalId, () => true);
  if (heldInput(terminalId) !== null) {
    throw new Error("Claude's input still holds text. Check the terminal.");
  }
  return held;
}
