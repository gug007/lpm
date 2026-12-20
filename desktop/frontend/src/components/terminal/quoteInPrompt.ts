import type { Terminal } from "@xterm/xterm";
import { useComposerStore } from "../../store/composer";
import { insertComposerText } from "../../store/composerDrafts";
import type { TerminalTargetInfo } from "../../store/terminalTargets";
import { formatQuote } from "../composerQuote";
import { terminalSelectionText } from "./copySelection";

// The selection, cleaned the way Copy cleans it, into the target's input as a
// quote. A closed input opens with the quote in it.
export function quoteSelectionInPrompt(term: Terminal, target: TerminalTargetInfo): void {
  const text = terminalSelectionText(term);
  if (!text) return;
  if (!insertComposerText(target.id, target.historyKey, formatQuote(text), true)) {
    useComposerStore.getState().setOpen(true);
  }
  term.clearSelection();
}
