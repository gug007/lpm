import { create } from "zustand";
import type { ProjectInfo } from "../types";
import { useAppStore } from "./app";
import { useProjectClaudeTabs, type ProjectClaudeTabs } from "./projectClaudeTabs";

export interface ProjectSessions {
  projectName: string;
  // Its Claude tabs, in tab-strip order.
  ids: string[];
}

interface SessionModelQuestionState {
  asked: ProjectSessions[] | null;
}

/** The sessions the model dialog lists; null while it is closed. */
export const useSessionModelQuestion = create<SessionModelQuestionState>(() => ({ asked: null }));

function familyOf(projectName: string, projects: ProjectInfo[]): string[] {
  const original = projects.find((p) => p.name === projectName)?.parentName || projectName;
  return [original, ...projects.filter((p) => p.parentName === original).map((p) => p.name)];
}

/** The open Claude sessions of a project and of its copies, the project's own
 *  first and those of the project it was copied from when it is a copy. */
export function familySessions(
  projectName: string,
  projects: ProjectInfo[],
  tabs: Record<string, ProjectClaudeTabs>,
): ProjectSessions[] {
  return familyOf(projectName, projects).flatMap((name) => {
    const ids = tabs[name]?.ids ?? [];
    return ids.length > 0 ? [{ projectName: name, ids }] : [];
  });
}

/** How many of a project and its copies this window hasn't opened. It knows no
 *  sessions of theirs, so none is listed. */
export function unopenedInFamily(
  projectName: string,
  projects: ProjectInfo[],
  tabs: Record<string, ProjectClaudeTabs>,
): number {
  return familyOf(projectName, projects).filter((name) => !(name in tabs)).length;
}

export function askSessionModel(projectName: string): void {
  const { byProject } = useProjectClaudeTabs.getState();
  const asked = familySessions(projectName, useAppStore.getState().projects, byProject);
  if (asked.length > 0) useSessionModelQuestion.setState({ asked });
}

export function closeSessionModel(): void {
  useSessionModelQuestion.setState({ asked: null });
}
