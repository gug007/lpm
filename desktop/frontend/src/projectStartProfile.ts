import type { ProjectInfo } from "./types";

// With no profile of this name declared, it starts every service.
export const EVERY_SERVICE = "default";

// The profile Start runs: the one in use, else the last one used. With neither
// the backend picks, as for the CLI: `default` when the project has one,
// otherwise every service. Naming a profile here would start that one instead.
export function projectStartProfile(project: Pick<ProjectInfo, "activeProfile" | "lastProfile">): string {
  return project.activeProfile || project.lastProfile || "";
}

/** The declared profile Start runs, or "" when it starts every service. */
export function runProfile(project: Pick<ProjectInfo, "activeProfile" | "lastProfile" | "profiles">): string {
  const name = projectStartProfile(project) || EVERY_SERVICE;
  return project.profiles.some((p) => p.name === name) ? name : "";
}

/** The name Start carries: the last profile used, while it's a declared one. */
export function startLabelProfile(project: Pick<ProjectInfo, "lastProfile" | "profiles">): string {
  const { lastProfile, profiles } = project;
  return lastProfile && profiles.some((p) => p.name === lastProfile) ? lastProfile : "";
}

/** Whether every service is a choice beside the profiles: with a `default` of
 *  its own, that is what a project starts instead. */
export const offersEveryService = (project: Pick<ProjectInfo, "profiles">): boolean =>
  project.profiles.length > 0 && !project.profiles.some((p) => p.name === EVERY_SERVICE);
