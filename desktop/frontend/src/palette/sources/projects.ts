import { agentStateOf } from "../../agentStatus";
import { findParentProject, projectDisplayName } from "../../components/ProjectNameDisplay";
import type { AwayProject } from "../../peer/awayProjects";
import { peerRawName } from "../../peer/markers";
import type { ProjectInfo } from "../../types";
import type { PaletteItem } from "../types";
import { whereDetail, type Machines } from "./where";

export interface ProjectActs {
  open: (name: string) => void;
  toggle: (name: string) => void;
}

const RECENT = 5;

function copyOf(project: ProjectInfo, projects: ProjectInfo[]): string | undefined {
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
  machines: Machines = {},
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
      detail: whereDetail(copyOf(project, projects), project.name, machines),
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

// The projects of computers that aren't connected, as they were listed last.
// Return opens the page that brings the computer back, and nothing of theirs
// runs from here meanwhile.
export function awayProjectItems(
  away: readonly AwayProject[],
  open: (name: string) => void,
  machines: Machines,
): PaletteItem[] {
  return away.map((project) => ({
    id: `project:${project.name}`,
    kind: "project",
    title: projectDisplayName(project, findParentProject(project, [...away])),
    detail: whereDetail(undefined, project.name, machines),
    keywords: peerRawName(project.name),
    status: "Not connected",
    dim: true,
    aside: true,
    open: { label: "Open", run: () => open(project.name) },
  }));
}
