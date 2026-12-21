import { RemoteSetComposerDraft } from "../../bridge/commands";
import { peerSlugOf } from "../peer/markers";
import { activeDraftText } from "./composerDrafts";

const told = new Set<string>();

// Tells the phone what a tab's input holds as the tab opens. A composer tells it
// only once something is typed there, so without this a phone found a prompt
// kept from before a relaunch missing, and typed over it.
export function tellPhoneOfDraft(terminalId: string, historyKey: string): void {
  if (told.has(terminalId) || peerSlugOf(terminalId) !== null) return;
  told.add(terminalId);
  const text = activeDraftText(terminalId, historyKey);
  if (text) void RemoteSetComposerDraft(terminalId, text).catch(() => {});
}
