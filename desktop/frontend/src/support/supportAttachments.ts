import YAML from "yaml";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { redactDiagnosticString } from "../diagnostics";
import { peerRawName } from "../peer/markers";
import type { ProjectInfo } from "../types";

/** What the user reviews before it's attached. */
export type ReviewedKind = "log" | "config";

/** How many of the log's last lines the user is shown to review. */
export const LOG_LINES = 300;

const PROJECT_WORD = "my-project";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Named = Pick<ProjectInfo, "name" | "label" | "parentName">;

/** Every name the user knows their projects by: folder names, the names a paired computer gives them, labels. */
export function projectNames(projects: Named[]): string[] {
  return projects.flatMap((p) => [p.name, peerRawName(p.name), displayNameForProjectName(p.name, projects)]);
}

/** `text` with each of `names` that stands as a whole word put as `by`, longest first. */
export function replaceNames(text: string, names: string[], by: string): string {
  return [...new Set(names)]
    .filter((name) => name.trim().length > 2)
    .sort((a, b) => b.length - a.length)
    .reduce(
      (text, name) => text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, "giu"), by),
      text,
    );
}

/** Text with the given project names, home folder names, paths and credentials taken out. */
export function redactNamed(text: string, names: string[]): string {
  return replaceNames(text, names, PROJECT_WORD)
    .split("\n")
    .map((line) => redactDiagnosticString(line.replace(/(\/\/)[^/\s:@]+:[^/\s@]+@/g, "$1[REDACTED]@")))
    .join("\n")
    .trim();
}

/** A project's config, redacted: the names of `projects` go, and those it gives itself, which lpm may not know. */
export function redactConfig(config: string, projects: Named[]): string {
  const doc = YAML.parseDocument(config);
  const own = ["name", "label", "parent_name"].map((key) => String(doc.get(key) ?? ""));
  return redactNamed(config, [...projectNames(projects), ...own]);
}
