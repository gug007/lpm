import { stripMarker } from "./peer/markers";

export type ConfigTarget = "user" | "repo" | "global";

export const USER_TARGET = {
  value: "user" as const,
  label: "This project",
  tooltip: "Your personal settings for this project, kept in lpm. Only you see them.",
};
export const REPO_TARGET = {
  value: "repo" as const,
  label: "Shared",
  tooltip:
    "The .lpm.yml inside the project folder. Anyone who opens this project gets the same actions, services, and profiles.",
};
export const GLOBAL_TARGET = {
  value: "global" as const,
  label: "All projects",
  tooltip: "global.yml: defaults shared across all your projects, used where a project doesn't override them.",
};

// Which file each scope edits, said under the switch.
export function targetFile(target: ConfigTarget, projectName: string): { path: string; note: string } {
  if (target === "repo") return { path: ".lpm.yml", note: "in the project folder, committed with the code for everyone who opens it" };
  if (target === "global") return { path: "~/.lpm/global.yml", note: "defaults every project uses unless it sets its own" };
  return { path: `~/.lpm/projects/${stripMarker(projectName)}.yml`, note: "your own settings for this project, kept in lpm" };
}
