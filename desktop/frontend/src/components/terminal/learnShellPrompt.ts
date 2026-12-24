import type { Terminal } from "@xterm/xterm";
import { TerminalForegroundCommand } from "../../../bridge/commands";
import { isShellAtPrompt } from "../../shellCommand";
import { noteShellAtPrompt, useTerminalCommands } from "../../store/terminalCommands";

// By then a shell that just started has reported its prompt, and the screen of
// one that ran on is back.
const SETTLED_MS = 2_000;

/** A shell reports its prompt as it comes back to it, which a window that shows
 *  the terminal only later has missed: on a connected computer, or after lpm
 *  restarted and its terminals ran on. That one asks once instead. */
export function learnShellPrompt(terminalId: string, term: Terminal): void {
  const told = () => useTerminalCommands.getState().atPrompt[terminalId] !== undefined;
  window.setTimeout(async () => {
    if (told()) return;
    const foreground = await TerminalForegroundCommand(terminalId).catch(() => "");
    // A script that runs an agent goes by its shell's name too.
    if (!told() && isShellAtPrompt(foreground) && !term.modes.sendFocusMode) noteShellAtPrompt(terminalId);
  }, SETTLED_MS);
}
