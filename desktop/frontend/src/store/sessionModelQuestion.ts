import { create } from "zustand";
import type { ProjectInfo } from "../types";
import { useProjectClaudeTabs, type ProjectClaudeTabs } from "./projectClaudeTabs";

export interface ProjectSessions {
  projectName: string;
  // Its Claude tabs, in tab-strip order.
  ids: string[];
}

interface SessionModelQuestion {
  // The projects it was asked for, those with no session to list included.
  projectNames: string[];
  sessions: ProjectSessions[];
}

/** The sessions the model dialog lists; null while it is closed. */
export const useSessionModelQuestion = create<{ asked: SessionModelQuestion | null }>(() => ({ asked: null }));

/** A project and its copies, or those of the project it was copied from when it
 *  is a copy. */
export function familyOf(projectName: string, projects: ProjectInfo[]): string[] {
  const original = projects.find((p) => p.name === projectName)?.parentName || projectName;
  return [original, ...projects.filter((p) => p.parentName === original).map((p) => p.name)];
}

/** The open Claude sessions of these projects, in their order. */
export function sessionsOf(projectNames: string[], tabs: Record<string, ProjectClaudeTabs>): ProjectSessions[] {
  return projectNames.flatMap((projectName) => {
    const ids = tabs[projectName]?.ids ?? [];
    return ids.length > 0 ? [{ projectName, ids }] : [];
  });
}

export function askSessionModel(projectNames: string[]): void {
  const sessions = sessionsOf(projectNames, useProjectClaudeTabs.getState().byProject);
  if (sessions.length > 0) useSessionModelQuestion.setState({ asked: { projectNames, sessions } });
}

export function closeSessionModel(): void {
  useSessionModelQuestion.setState({ asked: null });
}
