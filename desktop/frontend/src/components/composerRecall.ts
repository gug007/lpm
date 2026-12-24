// Arrow Up/Down walk through a sent-message ring (recallRing). The cursor sits at
// -1 while the live draft is in the field and at 0..n-1 (newest first) while a
// recalled message is. Stepping off the live draft parks it in the stash so
// stepping back down restores what was being typed rather than emptying the
// field — the field is the draft's only copy, and recall overwrites it. What
// the draft stands for (its to-do) goes into the stash with it, as the message
// recalled over it isn't that.

import type { ComposerHistoryEntry, ComposerStash } from "../store/composerDrafts";

export interface RecallCursor {
  index: number;
  stash: ComposerStash | null;
}

export interface RecallStep extends RecallCursor {
  entry: ComposerStash; // what the field should hold after the step
}

const EMPTY: ComposerStash = { text: "", images: {} };

// One step through the ring, or null when the step is a no-op (no history yet,
// or already at the oldest message / the live draft). `live` is the field's
// current content, parked only when the cursor leaves the live draft.
export function stepRecall(
  cursor: RecallCursor,
  delta: 1 | -1,
  history: ComposerHistoryEntry[],
  live: ComposerStash,
): RecallStep | null {
  if (history.length === 0) return null;
  const index = Math.min(history.length - 1, Math.max(-1, cursor.index + delta));
  if (index === cursor.index) return null;
  const stash = cursor.index === -1 ? live : cursor.stash;
  if (index !== -1) return { index, stash, entry: history[index] };
  return { index, stash: null, entry: stash ?? EMPTY };
}

// The ring ↑ walks: what this terminal sent, then what was sent anywhere in its
// project (the original and every copy of it), each prompt once, newest first.
export function recallRing(
  own: ComposerHistoryEntry[],
  project: ComposerHistoryEntry[],
): ComposerHistoryEntry[] {
  const seen = new Set<string>();
  return [...own, ...project].filter((entry) => {
    const key = entry.text.trimEnd();
    if (!key.trim() || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface RecalledPrompt extends ComposerHistoryEntry {
  terminalId: string;
}

// The project's prompts, newest first, with those sent from `historyKey`'s tab
// ahead of the rest.
export function ownFirst(prompts: RecalledPrompt[], historyKey: string): ComposerHistoryEntry[] {
  const own = prompts.filter((p) => p.terminalId === historyKey);
  const rest = prompts.filter((p) => p.terminalId !== historyKey);
  return [...own, ...rest].map(({ text, images }) => ({ text, images }));
}
