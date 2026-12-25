import { create } from "zustand";

// Pictures and files on their way into a prompt: each has its chip in the text
// from the moment it's pasted, and its path once it's saved (or uploaded, for a
// connected computer). Kept by input tab, so the wait outlives a switch to
// another prompt or terminal.
export type SavingKind = "image" | "file";

interface Saving {
  kind: SavingKind;
  // False once its chip is deleted: nothing waits for it, though ⌘Z may bring it back.
  wanted: boolean;
}

const saving = new Map<string, Map<number, Saving>>();
const landed = new Map<string, string>();
const waiting = new Map<string, { settled: (ok: boolean) => void; ok: boolean }>();
const pathKey = (tabId: string, token: number) => `${tabId}:${token}`;

// The tabs with a chip still waited for.
const useWaited = create<Record<string, true>>(() => ({}));

function refresh(tabId: string): void {
  const waited = [...(saving.get(tabId)?.values() ?? [])].some((one) => one.wanted);
  if (waited !== !!useWaited.getState()[tabId]) {
    useWaited.setState((state) => {
      if (waited) return { ...state, [tabId]: true as const };
      const { [tabId]: _done, ...rest } = state;
      return rest;
    }, true);
  }
  const held = waiting.get(tabId);
  if (waited || !held) return;
  waiting.delete(tabId);
  // Not in the middle of the edit that ended the wait.
  queueMicrotask(() => held.settled(held.ok));
}

/** Whether a prompt still waits for something pasted into it. */
export const useSavingImages = (tabId: string): boolean => useWaited((state) => !!state[tabId]);

export const savingKind = (tabId: string, token: number): SavingKind | undefined => saving.get(tabId)?.get(token)?.kind;

/** Where an image pasted into this tab since the app started was saved. */
export const landedPath = (tabId: string, token: number): string | undefined => landed.get(pathKey(tabId, token));

export function beginSaving(tabId: string, tokens: number[], kind: (token: number) => SavingKind): void {
  const tab = saving.get(tabId) ?? new Map<number, Saving>();
  for (const token of tokens) tab.set(token, { kind: kind(token), wanted: true });
  saving.set(tabId, tab);
  refresh(tabId);
}

/** One is saved at `path`, or failed. Says whether its chip is still wanted.
 *  `place` puts the path in the prompt, before whatever waits for it goes on. */
export function endSaving(tabId: string, token: number, path: string | null, place: () => void): boolean {
  const tab = saving.get(tabId);
  const one = tab?.get(token);
  tab?.delete(token);
  if (tab?.size === 0) saving.delete(tabId);
  if (path) landed.set(pathKey(tabId, token), path);
  const wanted = one?.wanted ?? false;
  const held = waiting.get(tabId);
  if (!path && wanted && held) held.ok = false;
  place();
  refresh(tabId);
  return wanted;
}

/** The chips a tab holds now without a path: one deleted while saving isn't
 *  waited for, nor one whose number a recalled prompt's own picture took. */
export function noteSavingChips(tabId: string, present: Set<number>): void {
  const tab = saving.get(tabId);
  if (!tab) return;
  for (const [token, one] of tab) one.wanted = present.has(token);
  refresh(tabId);
}

/** Whether something must be waited for before the prompt goes. If so `settled`
 *  runs once it's over, and says whether all of it was saved. */
export function holdForSaving(tabId: string, settled: (ok: boolean) => void): boolean {
  if (!useWaited.getState()[tabId]) return false;
  if (!waiting.has(tabId)) waiting.set(tabId, { settled, ok: true });
  return true;
}

export const withoutToken = (text: string, token: number): string =>
  text.replace(new RegExp(` ?\\[Image #${token}\\]`, "g"), "");

/** A prompt's text without what isn't saved yet, for a copy kept on disk. What
 *  has its path in `paths` stays. */
export function withoutSaving(tabId: string, text: string, paths: ReadonlyMap<number, string>): string {
  const tokens = [...(saving.get(tabId)?.keys() ?? [])].filter((token) => !paths.has(token));
  return tokens.reduce(withoutToken, text);
}
