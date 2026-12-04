import type { ProjectInfo } from "./types";

const MAX_PARENT_HOPS = 8;

/** The original a duplicate was made from, plain copy or Git worktree, or the
 *  project itself. A hand-written parent chain is followed too, bounded and
 *  cycle-guarded like the backend's walk. */
export function originalProjectName(
  name: string,
  projects: readonly Pick<ProjectInfo, "name" | "parentName">[],
): string {
  const parents = new Map(projects.map((p) => [p.name, p.parentName]));
  const seen = new Set([name]);
  let original = name;
  for (let hop = 0; hop < MAX_PARENT_HOPS; hop++) {
    const parent = parents.get(original);
    if (!parent || seen.has(parent)) break;
    seen.add(parent);
    original = parent;
  }
  return original;
}
