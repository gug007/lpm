import { ownChoice } from "./claudeProjectPool";
import type { ProjectInfo } from "./types";

/** The copies that change account along with the projects named, because they
 *  follow them. Not an SSH project's: its Claude signs in on its own host. */
export function followersOf(names: string[], projects: ProjectInfo[]): string[] {
  return projects
    .filter((p) => names.includes(p.parentName ?? "") && !names.includes(p.name))
    .filter((p) => !p.isRemote && ownChoice(p).kind === "parent")
    .map((p) => p.name);
}
