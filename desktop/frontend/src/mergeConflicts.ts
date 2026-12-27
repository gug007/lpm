import type { ConflictSides, SideName } from "./conflictSides";

// Why a file is in conflict though git put no markers in it.
export type Unmarked = "oursDeleted" | "theirsDeleted" | "bothDeleted" | "binary";

export interface ConflictFile {
  path: string;
  // <<<<<<< lines left in the working copy.
  conflicts: number;
  // 1-based line of the first of them, 0 when none is left.
  firstLine: number;
  resolved: boolean;
  unmarked?: Unmarked;
  // Lines each side has that the other lacks, when Git can tell.
  oursOnly?: number;
  theirsOnly?: number;
}

export interface MergeState {
  merging: boolean;
  source: string;
  // A rebase stopped on them instead: `source` is what it goes on top of, and
  // `branch` the one being moved.
  rebasing?: boolean;
  branch?: string;
  files: ConflictFile[];
  // The AI at work on them, whoever set it on them: this dialog or a phone.
  resolving?: { line: string };
  // Only the unmerged paths are known: a paired Mac on an older lpm.
  legacy?: boolean;
}

export type ConflictSide = "ours" | "theirs";

export function stateFromPaths(paths: string[]): MergeState {
  return {
    merging: false,
    source: "",
    legacy: true,
    files: paths.map((path) => ({ path, conflicts: 0, firstLine: 0, resolved: false })),
  };
}

export function remainingFiles(state: MergeState): ConflictFile[] {
  return state.files.filter((f) => !f.resolved);
}

// Worth showing: files left to resolve, or a merge that only needs committing.
export function needsResolving(state: MergeState): boolean {
  return remainingFiles(state).length > 0 || state.merging || !!state.rebasing;
}

export function progressLabel(state: MergeState): string {
  const total = state.files.length;
  if (total === 0) return "No conflicts left";
  const done = total - remainingFiles(state).length;
  return `${done} of ${total} file${total === 1 ? "" : "s"} resolved`;
}

function unmarkedLabel(unmarked: Unmarked, { keep, take }: ConflictSides): string {
  if (unmarked === "bothDeleted") return "deleted in both";
  if (unmarked === "binary") return "binary file";
  const side = unmarked === "oursDeleted" ? "ours" : "theirs";
  return `deleted in ${(keep.side === side ? keep : take).short}`;
}

export function fileStateLabel(
  file: ConflictFile,
  sides: ConflictSides,
  used?: ConflictSide,
  legacy = false,
): string {
  if (legacy) return "";
  if (file.resolved) {
    if (!used) return "resolved";
    return sides.keep.side === used ? `resolved · kept ${sides.keep.short}` : `resolved · took ${sides.take.short}`;
  }
  if (file.conflicts === 0) {
    return file.unmarked ? unmarkedLabel(file.unmarked, sides) : "no markers left";
  }
  return `${file.conflicts} conflict${file.conflicts === 1 ? "" : "s"}`;
}

// What a side's button does to the file, and how much of the other it drops.
export function sideTooltip(file: ConflictFile, pick: SideName, other: SideName): string {
  const deleted = file.unmarked === (pick.side === "ours" ? "oursDeleted" : "theirsDeleted");
  if (deleted) return `Delete the file, as ${pick.name} does`;
  const dropped = pick.side === "ours" ? file.theirsOnly : file.oursOnly;
  const whole = `Use the whole file from ${pick.name}`;
  if (dropped === undefined) return whole;
  if (dropped === 0) return `${whole}. Nothing from ${other.name} is lost`;
  return `${whole}. Drops ${dropped} line${dropped === 1 ? "" : "s"} of ${other.name}`;
}

export function mergeTitle(state: MergeState, target: string): string {
  if (state.rebasing) {
    if (!state.branch) return "Rebase conflicts";
    return state.source ? `Rebasing ${state.branch} onto ${state.source}` : `Rebasing ${state.branch}`;
  }
  if (state.source && target) return `Merging ${state.source} into ${target}`;
  if (state.source) return `Merging ${state.source}`;
  return "Merge conflicts";
}
