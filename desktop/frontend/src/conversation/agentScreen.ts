import type { Terminal } from "@xterm/xterm";
import { interactiveSessions } from "../components/InteractivePane";
import { screenLines } from "../components/terminal/consoleActions";
import { agentInput, agentInputText, inShellMode } from "./rewindScreen";
import { typedLines } from "./typedLines";

const POLL_MS = 60;

/** The rows an agent's terminal shows now, without a panel it draws beside them. */
export const screenRows = (terminalId: string): string[] => shown(terminalId, (term) => screenLines(term));

/** What's typed in Claude's input box, null when it's empty: the suggestion
 *  Claude shows faint in an empty box doesn't count. */
export const heldInput = (terminalId: string): string | null => agentInput(shown(terminalId, typedLines));

/** All of it, wrapped as it's drawn, "" when the box is empty. */
export const heldInputText = (terminalId: string): string => agentInputText(shown(terminalId, typedLines));

export const heldInShellMode = (terminalId: string): boolean => inShellMode(shown(terminalId, typedLines));

/** Whether a message is still being typed into the agent. */
export const isDelivering = (terminalId: string): boolean => interactiveSessions.get(terminalId)?.delivering ?? false;

function shown(terminalId: string, read: (term: Terminal, from: number, to: number) => string[]): string[] {
  const term = interactiveSessions.get(terminalId)?.term;
  if (!term) return [];
  const top = term.buffer.active.baseY;
  return read(term, top, top + term.rows);
}

/** How many columns wide the agent's terminal is. */
export function screenCols(terminalId: string): number {
  return interactiveSessions.get(terminalId)?.term.cols ?? 0;
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `read`'s first truthy answer, or null once `within` ms have gone by. */
export async function until<T>(read: () => T | null | undefined | false, within: number): Promise<T | null> {
  const end = Date.now() + within;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > end) return null;
    await sleep(POLL_MS);
  }
}
