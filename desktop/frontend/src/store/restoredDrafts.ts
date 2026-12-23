import { peerSlugOf } from "../peer/markers";
import { activePrompt } from "./composerDrafts";
import { showDraftOnPhone } from "./phoneDraft";

const told = new Set<string>();

// Tells the phone what a tab's input holds as the tab opens. A composer tells it
// only once something is typed there, so without this a phone found a prompt
// kept from before a relaunch missing, and typed over it.
export function tellPhoneOfDraft(terminalId: string, historyKey: string): void {
  if (told.has(terminalId) || peerSlugOf(terminalId) !== null) return;
  told.add(terminalId);
  const prompt = activePrompt(terminalId, historyKey);
  if (prompt?.text) showDraftOnPhone(terminalId, prompt.text, prompt.todoId);
}
