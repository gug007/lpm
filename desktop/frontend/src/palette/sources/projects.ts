import { agentStateOf } from "../../agentStatus";
import { findParentProject, projectDisplayName } from "../../components/ProjectNameDisplay";
import type { ProjectInfo } from "../../types";
import type { PaletteItem } from "../types";

export interface ProjectActs {
  open: (name: string) => void;
  toggle: (name: string) => void;
}

const RECENT = 5;

function where(project: ProjectInfo, projects: ProjectInfo[]): string | undefined {
  const parent = project.parentName ? projects.find((p) => p.name === project.parentName) : undefined;
  if (project.worktree) {
    const branch = project.worktreeBranch ? ` · ${project.worktreeBranch}` : "";
    return `worktree of ${parent ? projectDisplayName(parent) : project.parentName}${branch}`;
  }
  if (parent) return `copy of ${projectDisplayName(parent)}`;
  return undefined;
}

// Every project and copy in the sidebar. Return opens it, ⌘Return starts or
// stops it; the last few opened show before anything is typed.
export function projectItems(
  projects: ProjectInfo[],
  selected: string | null,
  recent: readonly string[],
  acts: ProjectActs,
): PaletteItem[] {
  const recentShown = recent.filter((name) => name !== selected).slice(0, RECENT);
  return projects.map((project) => {
    const states = (project.statusEntries ?? []).map((e) => agentStateOf(e.value));
    const waiting = states.includes("needs-you");
    const at = recentShown.indexOf(project.name);
    return {
      id: `project:${project.name}`,
      kind: "project",
      title: projectDisplayName(project, findParentProject(project, projects)),
      detail: where(project, projects),
      keywords: `${project.name} ${project.root} ${project.about ?? ""}`,
      status: waiting ? "Needs you" : project.running ? "running" : undefined,
      tone: waiting ? "amber" : project.running ? "green" : undefined,
      boost: at === -1 ? 0 : RECENT - at,
      featured: at !== -1,
      open: { label: "Open", run: () => acts.open(project.name) },
      alt: { label: project.running ? "Stop" : "Start", run: () => acts.toggle(project.name) },
    };
  });
}
