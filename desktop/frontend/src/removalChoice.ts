import type { ProjectInfo } from "./types";

type Ticked = Pick<ProjectInfo, "name" | "parentName">;

// Leaves a project out of a delete of several, or takes it back in. An original
// can't go without its copies: sparing a copy spares it too, and ticking it again
// ticks them all.
export function toggleSpared(
  projects: readonly Ticked[],
  spared: ReadonlySet<string>,
  { name, parentName }: Ticked,
): ReadonlySet<string> {
  const next = new Set(spared);
  if (next.delete(name)) {
    if (!parentName) for (const copy of projects) if (copy.parentName === name) next.delete(copy.name);
    return next;
  }
  next.add(name);
  if (parentName && projects.some((p) => p.name === parentName)) next.add(parentName);
  return next;
}
