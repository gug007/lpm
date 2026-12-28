import type { Terminal } from "@xterm/xterm";
import { TerminalAtPrompt, TerminalForegroundCommand } from "../../../bridge/commands";
import { shellHasTab } from "../../agentAway";
import { agentStarting, notePastesMarked } from "../../agentStarting";
import { isShellAtPrompt, shellReports } from "../../shellCommand";
import { noteProgramRuns, noteShellAtPrompt, useTerminalCommands } from "../../store/terminalCommands";

// By then a shell that just started has reported its prompt, and the screen of
// one that ran on is back.
const SETTLED_MS = 2_000;

const foregroundOf = (terminalId: string) => TerminalForegroundCommand(terminalId).catch(() => "");

/** A shell reports its prompt as it comes back to it, which a window that shows
 *  the terminal only later has missed: on a connected computer, or after lpm
 *  restarted and its terminals ran on. That one asks once instead. A shell that
 *  won't say when it runs a command stays unknown: it would pass for one at its
 *  prompt for good, with an agent running in it. */
export function learnShellPrompt(terminalId: string, term: Terminal): void {
  window.setTimeout(() => void learn(terminalId, () => !term.modes.sendFocusMode), SETTLED_MS);
}

/** The same for a tab's chat, whose terminal this window may not show at all: a
 *  message sent there would run in the shell with nothing to be seen of it. */
export async function learnChatShell(terminalId: string): Promise<void> {
  if (!agentStarting(terminalId)) await learn(terminalId, () => false);
}

// `quiet` tells for a computer that can't say whether its shell has the terminal:
// a script that runs an agent goes by its shell's name too.
async function learn(terminalId: string, quiet: () => boolean): Promise<void> {
  const told = () => useTerminalCommands.getState().atPrompt[terminalId] !== undefined;
  if (told() || !shellReports(await foregroundOf(terminalId))) return;
  const atPrompt: boolean | null = await TerminalAtPrompt(terminalId).catch(() => null);
  if (!told() && (atPrompt ?? quiet())) noteShellAtPrompt(terminalId);
}

/** Something in the terminal turned focus reports on, as an agent does. A bash
 *  before 4.4, such as the one macOS has, says how a command ended but not that it
 *  runs one, so the shell still passes for being at its prompt: ask what runs. */
export async function noticeProgram(terminalId: string, term: Terminal): Promise<void> {
  if (!shellHasTab(terminalId)) return;
  const foreground = await foregroundOf(terminalId);
  if (!foreground || isShellAtPrompt(foreground) || !term.modes.sendFocusMode) return;
  noteProgramRuns(terminalId);
  if (term.modes.bracketedPasteMode) notePastesMarked(terminalId);
}
