import { peerRawName } from "../peer/markers";
import { GLOBAL_TERMINALS_KEY, GLOBAL_TERMINALS_LABEL } from "../terminals";
import { type ProjectInfo } from "../types";

// What a project's shown name is worked out from.
type Named = Pick<ProjectInfo, "name" | "label" | "parentName">;

interface ProjectNameDisplayProps {
  project: ProjectInfo;
  parent?: ProjectInfo;
}

function duplicateDisplayName(project: Named, parent?: Named): string | null {
  const parentName = project.parentName;
  if (parent && parentName && project.name.startsWith(parentName + "-")) {
    return (parent.label || parent.name) + project.name.slice(parentName.length);
  }
  return null;
}

export function findParentProject<P extends Named>(
  project: Named | undefined,
  projects: P[],
): P | undefined {
  return project?.parentName
    ? projects.find((p) => p.name === project.parentName)
    : undefined;
}

export function projectDisplayName(project: Named, parent?: Named): string {
  return project.label || duplicateDisplayName(project, parent) || project.name;
}

// The friendly name for a project known only by its folder name, resolved
// against the project list: its label, else a duplicate's inherited name, else
// the raw folder name (or the name itself when it isn't a known project).
export function displayNameForProjectName(name: string, projects: Named[]): string {
  const project = projects.find((p) => p.name === name);
  // A project of a computer that isn't connected is no longer listed.
  if (!project) return peerRawName(name);
  return projectDisplayName(project, findParentProject(project, projects));
}

// Where a tab lives, as people read it: its project's name, or the Terminals.
export function tabHomeName(name: string, projects: Named[]): string {
  return name === GLOBAL_TERMINALS_KEY ? GLOBAL_TERMINALS_LABEL : displayNameForProjectName(name, projects);
}

export function ProjectNameDisplay({ project, parent }: ProjectNameDisplayProps) {
  const inherited = !project.label && duplicateDisplayName(project, parent);
  if (inherited) {
    return <span className="text-[var(--text-muted)]">{inherited}</span>;
  }
  return <>{projectDisplayName(project, parent)}</>;
}
