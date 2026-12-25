import { loadComposerDraft, saveComposerDraft, isLoneBlank, type ComposerDraft, type ComposerInputTab } from "./composerDrafts";
import { landedPath, savingKind, withoutToken } from "./composerSavingImages";

// What reaches one prompt of a terminal's input after its composer may have
// been swapped out: a closed prompt put back, a pasted image saved. A mounted
// composer takes it live; otherwise it goes into the parked draft.
interface TabEvents {
  restored: (tab: ComposerInputTab, index: number) => void;
  // `path` null: it couldn't be saved, and its chip goes.
  imageSaved: (tabId: string, token: number, path: string | null) => void;
}

const subs = new Map<string, TabEvents>();

export function subscribeTabEvents(terminalId: string, events: TabEvents): () => void {
  subs.set(terminalId, events);
  return () => {
    if (subs.get(terminalId) === events) subs.delete(terminalId);
  };
}

/** Puts a tab back among `tabs`; a lone blank one makes way for it. */
export function withTabBack(tabs: ComposerInputTab[], tab: ComposerInputTab, index: number): ComposerInputTab[] {
  if (isLoneBlank(tabs)) return [tab];
  return [...tabs.slice(0, index), tab, ...tabs.slice(index)];
}

/** Puts a saved image's path in its tab, or takes out the chip of one that failed.
 *  A number that has its path is another picture's, from a recalled prompt. */
export function settleTabImage(tab: ComposerInputTab, token: number, path: string | null): void {
  if (tab.imagePaths.has(token)) return;
  if (path) tab.imagePaths.set(token, path);
  else tab.text = withoutToken(tab.text, token);
}

// What was still being saved when its tab was closed and ended meanwhile.
function settleClosedImages(tab: ComposerInputTab): void {
  for (const [, digits] of tab.text.matchAll(/\[Image #(\d+)\]/g)) {
    const image = Number(digits);
    if (savingKind(tab.id, image)) continue;
    settleTabImage(tab, image, landedPath(tab.id, image) ?? null);
  }
}

function editParked(terminalId: string, historyKey: string, edit: (draft: ComposerDraft) => ComposerDraft | null): void {
  const durable = historyKey === terminalId ? undefined : historyKey;
  const draft = loadComposerDraft(terminalId, durable);
  const next = edit(draft ?? { tabs: [], activeTabId: "", history: [] });
  if (next) saveComposerDraft(terminalId, next, durable);
}

export function restoreTab(terminalId: string, historyKey: string, tab: ComposerInputTab, index: number): void {
  settleClosedImages(tab);
  const live = subs.get(terminalId);
  if (live) return live.restored(tab, index);
  editParked(terminalId, historyKey, (draft) => ({ ...draft, tabs: withTabBack(draft.tabs, tab, index), activeTabId: tab.id }));
}

export function deliverSavedImage(terminalId: string, historyKey: string, tabId: string, token: number, path: string | null): void {
  const live = subs.get(terminalId);
  if (live) return live.imageSaved(tabId, token, path);
  editParked(terminalId, historyKey, (draft) => {
    const tab = draft.tabs.find((t) => t.id === tabId);
    if (!tab) return null;
    settleTabImage(tab, token, path);
    return draft;
  });
}
