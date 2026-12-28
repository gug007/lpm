import type { AgentDialog, AgentDialogOption } from "./agentDialog";

// Answers being written under a question in the sidebar, by terminal, question
// and choice: the same question moves between its row and the dock at the end of
// the list as the list scrolls, or opens in full beside it, and what was typed
// so far goes along.
const drafts = new Map<string, string>();
const dropping = new Set<(key: string) => void>();

export const askDraftKey = (terminalId: string, dialog: AgentDialog, option: AgentDialogOption): string =>
  `${terminalId}\0${dialog.question}\0${option.key}`;

export const askDraft = (key: string): string | undefined => drafts.get(key);

export function keepAskDraft(key: string, text: string): void {
  if (text) drafts.set(key, text);
  else drafts.delete(key);
}

/** Drops what's being written for `dialog`, once it's answered: the same question
 *  asked again starts empty, in a field still open for it too. */
export function dropAskDrafts(terminalId: string, dialog: AgentDialog): void {
  for (const option of dialog.options) {
    if (!option.input) continue;
    const key = askDraftKey(terminalId, dialog, option);
    drafts.delete(key);
    dropping.forEach((dropped) => dropped(key));
  }
}

/** Tells `dropped` the key of each draft dropped, until the returned function is called. */
export function onAskDraftDropped(dropped: (key: string) => void): () => void {
  dropping.add(dropped);
  return () => void dropping.delete(dropped);
}

/** The choice of `dialog` an answer is being written for, if any. */
export const draftedChoice = (terminalId: string, dialog: AgentDialog): AgentDialogOption | undefined =>
  dialog.options.find((option) => option.input && askDraft(askDraftKey(terminalId, dialog, option)));
