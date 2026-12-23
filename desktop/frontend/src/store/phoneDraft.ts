import { RemoteSetComposerDraft } from "../../bridge/commands";
import { peerSlugOf } from "../peer/markers";

// Shows a phone what a tab's input holds, when no composer is on screen to do
// it. A paired computer's tab is that computer's to tell about. `todoId` is the
// to-do the prompt is: a phone that sends it says that to-do runs.
export function showDraftOnPhone(terminalId: string, text: string, todoId?: string): void {
  if (peerSlugOf(terminalId) === null) void RemoteSetComposerDraft(terminalId, text, todoId).catch(() => {});
}
