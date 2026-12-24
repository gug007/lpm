import { sameDialog, type AgentDialog } from "../agentDialog";

// An answered question can stay drawn while its agent's hooks run. Less than the
// 6 s Claude takes to say itself that it waits, were the same one asked again.
const LINGERS_MS = 5000;
// For a terminal, one on another computer too, to draw what comes after an answer.
const MOVES_ON_MS = 1000;

const answered = new Map<string, { dialog: AgentDialog; at: number; done: boolean }>();

/** `done` for an answer the question goes away with, as a ticked box isn't. */
export function noteAnswered(terminalId: string, dialog: AgentDialog, done = true): void {
  answered.set(terminalId, { dialog, at: Date.now(), done });
}

/** Whether `dialog` has its answer already and is only still drawn: another would go
 *  to the question after it. */
export function movingOn(terminalId: string, dialog: AgentDialog): boolean {
  const last = answered.get(terminalId);
  return !!last?.done && Date.now() - last.at < MOVES_ON_MS && sameDialog(last.dialog, dialog);
}

/** Whether `dialog`, on `terminalId`'s screen, is the one just answered from here. */
export function justAnswered(terminalId: string, dialog: AgentDialog): boolean {
  const last = answered.get(terminalId);
  return !!last && Date.now() - last.at < LINGERS_MS && sameDialog(last.dialog, dialog);
}
