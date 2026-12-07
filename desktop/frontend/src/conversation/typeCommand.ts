import { sendTerminalInput } from "../terminal-io";
import { heldInput, sleep, until } from "./agentScreen";

/** Types `command` into Claude's empty input box and sends it. */
export async function typeCommand(terminalId: string, command: string): Promise<void> {
  await sendTerminalInput(terminalId, command);
  await until(() => heldInput(terminalId)?.startsWith(command), 1000);
  await sleep(150);
  await sendTerminalInput(terminalId, "\r");
}
