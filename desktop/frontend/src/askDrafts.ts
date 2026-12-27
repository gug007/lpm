import type { AgentDialog, AgentDialogOption } from "./agentDialog";

// Answers being written under a question in the sidebar, by terminal, question
// and choice: the same question moves between its row and the dock at the end of
// the list as the list scrolls, or opens in full beside it, and what was typed
// so far goes along.
const drafts = new Map<string, string>();

export const askDraftKey = (terminalId: string, dialog: AgentDialog, option: AgentDialogOption): string =>
  `${terminalId}\0${dialog.question}\0${option.key}`;

export const askDraft = (key: string): string | undefined => drafts.get(key);

export function keepAskDraft(key: string, text: string): void {
  if (text) drafts.set(key, text);
  else drafts.delete(key);
}

/** The choice of `dialog` an answer is being written for, if any. */
export const draftedChoice = (terminalId: string, dialog: AgentDialog): AgentDialogOption | undefined =>
  dialog.options.find((option) => option.input && askDraft(askDraftKey(terminalId, dialog, option)));
