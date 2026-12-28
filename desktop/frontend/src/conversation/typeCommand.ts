import { sendMessageEnter, sendTerminalInput } from "../terminal-io";
import { heldInput, heldInShellMode, screenRows, sleep, until } from "./agentScreen";
import { showsInput } from "./rewindScreen";

const BACKSPACE = "\x7f";
const LEAVES_MS = 1000;

/** Types `command` into Claude's empty input box and sends it, unless a question
 *  takes the box's place meanwhile: Enter would answer that. */
export async function typeCommand(terminalId: string, command: string): Promise<void> {
  if (heldInShellMode(terminalId)) {
    await sendTerminalInput(terminalId, BACKSPACE);
    if (!(await until(() => !heldInShellMode(terminalId), LEAVES_MS))) {
      throw new Error("Claude's input is in shell mode. Check the terminal.");
    }
  }
  await sendTerminalInput(terminalId, command);
  await until(() => heldInput(terminalId)?.startsWith(command), 1000);
  await sleep(150);
  if (showsInput(screenRows(terminalId))) await sendMessageEnter(terminalId, false);
}
