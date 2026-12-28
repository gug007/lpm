import type { main } from "../bridge/models";
import type { DuplicatePromptSeed } from "./components/BulkDuplicateDialog";
import { newCopyDraft, type CopyDraft } from "./copyDrafts";
import { EMPTY_COMPOSER, type ComposerValue } from "./composerValue";
import type { OpenIssue } from "./issues";
import type { getSettings } from "./store/settings";
import type { ActionInfo, RunMode } from "./types";

export const MIN_COPIES = 1;
export const MAX_COPIES = 50;
export const clampCopies = (n: number) => Math.min(MAX_COPIES, Math.max(MIN_COPIES, n));

// Everything the duplicate dialog holds: what it opens with, and what it opens
// with again when nothing could be made.
export interface DuplicateDraft {
  copies: CopyDraft[];
  count: number;
  mode: RunMode;
  actionName: string;
  command: string;
  composer: ComposerValue;
  // Whether every copy has a task of its own rather than `composer`.
  taskEach: boolean;
  issue: OpenIssue | null;
  // The picked issue's text as it was put above the user's own in `composer`.
  issuePrompt: string;
  // The branch new worktrees start from; null for the commit the project is on.
  from: main.Branch | null;
  excludeUncommitted: boolean;
  reinstallDeps: boolean;
  pullLatest: boolean;
  groupName: string;
  runOpen: boolean;
  optionsOpen: boolean;
}

// The dialog as it first opens: the choices made last time, or the run a
// composer's "Run in duplicates" asks for.
export function freshDraft(
  source: string,
  runnable: ActionInfo[],
  s: ReturnType<typeof getSettings>,
  seed?: DuplicatePromptSeed,
): DuplicateDraft {
  // A saved action is kept only while the project still offers it.
  const savedAction =
    runnable.find((a) => a.name === s.duplicateActionName)?.name ?? runnable[0]?.name ?? "";
  let mode: RunMode = "none";
  if (s.duplicateRunMode === "action" && runnable.length > 0) mode = "action";
  else if (s.duplicateRunMode === "command") mode = "command";
  // Running the originating action, a clean command per copy, comes before
  // replaying the raw launch command.
  if (seed?.actionName) mode = "action";
  else if (seed?.command !== undefined) mode = "command";
  const count = seed?.count ? clampCopies(seed.count) : 1;

  return {
    copies: Array.from({ length: count }, () => newCopyDraft(source)),
    count,
    mode,
    actionName: seed?.actionName ?? savedAction,
    command: seed?.command ?? s.duplicateCommand ?? "",
    composer: seed?.prompt ?? EMPTY_COMPOSER,
    taskEach: false,
    issue: null,
    issuePrompt: "",
    from: null,
    excludeUncommitted: s.duplicateExcludeUncommitted ?? false,
    reinstallDeps: s.duplicateReinstallDeps ?? false,
    pullLatest: s.duplicatePullLatest ?? true,
    groupName: "",
    // A composer's run stays folded: its target and prompt are already set.
    runOpen: seed ? false : (s.duplicateRunSectionOpen ?? false),
    optionsOpen: s.duplicateOptionsSectionOpen ?? false,
  };
}
