import { EMPTY_COMPOSER, type ComposerValue } from "./composerValue";
import type { CopyDraft } from "./copyDrafts";
import type { RunChoice } from "./copyRuns";

// "One each" in the duplicate dialog: every copy has a task of its own, held
// apart from the shared prompt so that switching back and forth loses neither.

// What was written for one copy stays its own; the shared prompt starts the first.
export function toOneEach(copies: CopyDraft[], shared: ComposerValue): CopyDraft[] {
  return copies.map((c, i) => ({ ...c, task: c.override?.prompt ?? c.task ?? (i === 0 ? shared : null) }));
}

// Back to one task for all. A copy whose own run had a prompt of its own keeps it,
// as it was last written.
export function toSameTask(copies: CopyDraft[]): CopyDraft[] {
  return copies.map((c) =>
    c.override?.prompt ? { ...c, override: { ...c.override, prompt: c.task ?? EMPTY_COMPOSER } } : c,
  );
}

// The copies as they're sent: each on its own task, whichever run it's on.
export function withOwnTasks(copies: CopyDraft[], shared: RunChoice): CopyDraft[] {
  return copies.map((c) => ({ ...c, override: { ...(c.override ?? shared), prompt: c.task ?? EMPTY_COMPOSER } }));
}
