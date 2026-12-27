import { flushSync } from "react-dom";
import { KeepQuickTerminal } from "../../../bridge/commands";
import { EventsEmit } from "../../../bridge/runtime";
import { QUICK_TERMINAL_KEPT, type KeptQuickTerminal } from "../../keptQuickTerminal";
import { persistDraft } from "../../store/composerDraftPersist";
import { forgetComposerDraft, hasComposerText, loadComposerDraft } from "../../store/composerDrafts";
import { disposeInteractivePaneSession, interactiveSessions } from "../InteractivePane";
import { outputOf } from "../terminal/carriedOutput";

export const HISTORY_KEY = "quick-terminal";

// Gives the running shell to the main window as a tab: its output, and what is
// typed in the input but not sent, go along. `letGo` takes both off this window
// first, so only one screen reads the shell's output.
export async function keepAsTab(terminalId: string, letGo: () => void): Promise<void> {
  const { project, folder, replays } = (await KeepQuickTerminal(terminalId)) as {
    project: string;
    folder: string | null;
    replays: boolean;
  };
  const session = interactiveSessions.get(terminalId);
  const kept: KeptQuickTerminal = {
    id: terminalId,
    project,
    folder,
    historyKey: crypto.randomUUID(),
    output: replays || !session ? undefined : outputOf(session),
  };
  const draft = hasComposerText(terminalId, HISTORY_KEY) ? loadComposerDraft(terminalId, HISTORY_KEY) : undefined;
  flushSync(letGo);
  disposeInteractivePaneSession(terminalId);
  forgetComposerDraft(terminalId, HISTORY_KEY);
  if (draft) persistDraft(kept.historyKey, draft);
  EventsEmit(QUICK_TERMINAL_KEPT, kept);
}
