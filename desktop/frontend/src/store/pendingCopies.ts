import { projectDisplayName } from "../components/ProjectNameDisplay";
import type { PendingDuplicate, ProjectInfo } from "../types";
import { uniqueKey } from "../uniqueKey";
import { nameOnceMade } from "./copiesLeft";

// What a copy is going to be called, said before it's made. `id` is what its folder
// is named after.
export function pendingCopyNames(
  projects: ProjectInfo[],
  source: string,
  { label, id }: { label: string; id: string },
): Pick<PendingDuplicate, "name" | "label"> {
  const name = uniqueKey(nameOnceMade(projects, source, id)!, projects.map((p) => p.name));
  if (label) return { name, label };
  const parentName = projects.find((p) => p.name === source)?.parentName || source;
  const parent = projects.find((p) => p.name === parentName);
  return { name, label: projectDisplayName({ name, parentName }, parent) };
}

// A copy is listed before its setup is through, and has a row of its own from then on.
export function stillUnlisted(pending: PendingDuplicate[], projects: ProjectInfo[]): PendingDuplicate[] {
  if (pending.length === 0) return pending;
  const listed = new Set(projects.map((p) => p.name));
  return pending.filter((p) => !listed.has(p.name));
}
