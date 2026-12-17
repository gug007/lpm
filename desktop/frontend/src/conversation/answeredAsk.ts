import { sameDialog, type AgentDialog } from "../agentDialog";

// An answered question can stay drawn while its agent's hooks run. Less than the
// 6 s Claude takes to say itself that it waits, were the same one asked again.
const LINGERS_MS = 5000;

const answered = new Map<string, { dialog: AgentDialog; at: number }>();

export function noteAnswered(terminalId: string, dialog: AgentDialog): void {
  answered.set(terminalId, { dialog, at: Date.now() });
}

/** Whether `dialog`, on `terminalId`'s screen, is the one just answered from here. */
export function justAnswered(terminalId: string, dialog: AgentDialog): boolean {
  const last = answered.get(terminalId);
  return !!last && Date.now() - last.at < LINGERS_MS && sameDialog(last.dialog, dialog);
}
