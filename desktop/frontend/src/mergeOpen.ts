/** The merge or rebase Git has open, as a project's status tells it. */
export interface OpenMerge {
  // Files still in conflict.
  conflicts?: number;
  halfway?: "merge" | "rebase";
}

/** Whether Git waits on a merge or a rebase here, or on conflicts left by one. */
export function isMergeOpen(status: OpenMerge | null | undefined): boolean {
  return !!status && (!!status.halfway || (status.conflicts ?? 0) > 0);
}
