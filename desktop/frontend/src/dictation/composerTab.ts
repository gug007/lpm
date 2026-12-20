import { insertComposerText } from "../store/composerDrafts";
import { terminalTarget } from "../store/terminalTargets";
import { oneLine } from "./insert";

// The terminal each composer field writes for. A composer is unmounted while
// another tab of its pane is shown, so a take stopped from there finds its field
// gone and the prompt parked.
const terminals = new WeakMap<Element, string>();

export function noteComposerField(field: Element, terminalId: string): void {
  terminals.set(field, terminalId);
}

// Adds `text` to the prompt of the tab `field` belonged to and answers with that
// tab's name, or null when the field wasn't a composer's or its tab is closed.
export function insertIntoComposerTab(field: Element, text: string): string | null {
  const tab = terminalTarget(terminals.get(field) ?? "");
  if (!tab) return null;
  insertComposerText(tab.id, tab.historyKey, oneLine(text).trim());
  return tab.label;
}
