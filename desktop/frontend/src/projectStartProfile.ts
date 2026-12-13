import type { ProjectInfo } from "./types";

// With none active the backend picks, as for the CLI and lpm Link: `default`
// when the project has one, otherwise every service. Naming a profile here
// would start that one instead.
export function projectStartProfile(project: Pick<ProjectInfo, "activeProfile">): string {
  return project.activeProfile;
}
