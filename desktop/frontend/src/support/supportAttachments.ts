import { redactDiagnosticString } from "../diagnostics";

/** What the user reviews before it's attached. */
export type ReviewedKind = "log" | "config";

/** How many of the log's last lines the user is shown to review. */
export const LOG_LINES = 300;

const PROJECT_WORD = "my-project";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Each line with home folder names, credentials and the folders under home taken out. */
export function redactLines(text: string): string {
  return text
    .split("\n")
    .map((line) => redactDiagnosticString(line.replace(/(\/\/)[^/\s:@]+:[^/\s@]+@/g, "$1[REDACTED]@")))
    .join("\n")
    .trim();
}

/** Text with the given project names, home folder names, paths and credentials taken out. */
export function redactNamed(text: string, names: string[]): string {
  const named = names
    .filter((name) => name.trim().length > 2)
    .sort((a, b) => b.length - a.length)
    .reduce(
      (text, name) => text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, "giu"), PROJECT_WORD),
      text,
    );
  return redactLines(named);
}

export function lineCount(text: string): number {
  return text.trim() ? text.trim().split("\n").length : 0;
}
