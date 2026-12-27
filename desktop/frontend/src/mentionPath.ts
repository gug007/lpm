import type { Captured } from "./components/composerChips";
import { basename } from "./path";
import { isWindows } from "./platform";

// What Gemini CLI's own file picker escapes with a backslash; it reads a path
// back by dropping every backslash.
const GEMINI_ESCAPED = /([ \t()[\]{};|*?$`'"#&<>!~\\])/g;

// A path after "@" as the agent reads one with a space in it: Claude Code takes
// `@my file.txt` as a file named "my" and attaches nothing, so the path goes in
// quotes, as Claude's own picker writes it; Gemini CLI wants each space escaped.
export function mentionPath(path: string, agent?: string | null): string {
  if (!/\s/.test(path)) return path;
  if (agent === "gemini" && !isWindows) return path.replace(GEMINI_ESCAPED, "\\$1");
  return path.includes('"') ? path : `"${path}"`;
}

// Every form mentionPath writes `path` in, to find it in a text for any agent.
export function mentionForms(path: string): string[] {
  return [mentionPath(path), mentionPath(path, "gemini")];
}

// "@path" with a place in the file, in the form each agent takes: Claude Code
// attaches just those lines for `#L40-60`, Gemini CLI reads up to the space as
// the file's name, and the rest know the `:40` editors and compilers write.
function mentionAt(path: string, lines: string, agent?: string | null): string {
  if (agent === "claude") return `@${mentionPath(`${path}#L${lines}`, agent)}`;
  if (agent === "gemini") return `@${mentionPath(path, agent)} (${lines.includes("-") ? "lines" : "line"} ${lines})`;
  return `@${mentionPath(`${path}:${lines}`, agent)}`;
}

export interface FilePlace {
  // "40" or "40-60".
  lines?: string;
  // The other project the file is in, by name and root; `path` is then absolute.
  from?: string;
  root?: string;
}

// "@path" for a file, with the chip it shows as.
export function fileMention(path: string, agent?: string | null, { lines, from, root }: FilePlace = {}): Captured {
  const slash = path.lastIndexOf("/");
  return {
    text: lines ? mentionAt(path, lines, agent) : `@${mentionPath(path, agent)}`,
    spec: {
      kind: "file",
      label: lines ? `${basename(path)}:${lines}` : basename(path),
      detail: from ?? (slash > 0 ? path.slice(0, slash) : undefined),
      source: { path, ...(root && { root }), ...(lines && { line: Number.parseInt(lines, 10) }) },
    },
  };
}
