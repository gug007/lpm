import { promptBehind } from "../../composerPayload";
import { notePromptReturned } from "../../conversation/pending";
import { deliverPromptDraft } from "../../store/composerDrafts";
import { terminalTarget } from "../../store/terminalTargets";

// A prompt that left its message box but never reached the agent goes back there,
// and is no longer on its way in the chat.
export function returnPrompt(terminalId: string, input: string | string[]): void {
  const { text, images } = promptBehind(input);
  deliverPromptDraft(terminalId, terminalTarget(terminalId)?.historyKey ?? terminalId, text, images);
  notePromptReturned(terminalId, input);
}
