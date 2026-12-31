import { count, shortList } from "./count";

// Which projects take their actions from a template (config/template_use.rs).
export interface TemplateProject {
  name: string;
  label: string;
  // Through its own config, or its folder's .lpm.yml, which lpm leaves alone.
  uses?: "config" | "repo";
  // The actions it wouldn't have any more without the template.
  loses?: string[];
}

export interface TemplateUse {
  projects: TemplateProject[];
  // The global config gives it to every project.
  global: boolean;
}

export const usersOf = (use: TemplateUse): TemplateProject[] => use.projects.filter((p) => p.uses);

const projects = (n: number) => count(n, "project", "projects");

export function usedBy(use: TemplateUse): string {
  if (use.global) return "Used by every project";
  const n = usersOf(use).length;
  return n === 0 ? "Not used yet" : `Used by ${projects(n)}`;
}

export function losesText(project: TemplateProject): string {
  const lost = project.loses ?? [];
  return lost.length === 0 ? "loses no actions" : `loses ${shortList(lost)}`;
}

export function deleteLabel(use: TemplateUse): string {
  const n = usersOf(use).filter((p) => p.uses === "config").length;
  return n === 0 ? "Delete" : `Delete and update ${projects(n)}`;
}
