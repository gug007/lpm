// A note left on lines of a change, for the agent that made it.
export interface ReviewComment {
  id: string;
  /** As it reads from the project's folder. */
  path: string;
  /** "old" is the version before the change: a removed line, or the left of a split diff. */
  side: "new" | "old";
  /** Absent where the diff doesn't number its lines. */
  line?: number;
  endLine?: number;
  /** The agent's edit whose own diff it was left on: its lines are numbered as the file was then. */
  edit?: string;
  /** The lines commented on, as they read then, so the agent finds them even if they moved. */
  code: string;
  body: string;
}

/** "line 12", "lines 12–14", "old line 7". */
export function commentLines(c: Pick<ReviewComment, "line" | "endLine" | "side">): string {
  const old = c.side === "old" ? "old " : "";
  if (c.line === undefined) return c.side === "old" ? "the old version" : "this change";
  return c.endLine && c.endLine > c.line ? `${old}lines ${c.line}–${c.endLine}` : `${old}line ${c.line}`;
}

const QUOTED_LINES = 8;

function where(c: ReviewComment): string {
  const range = c.line === undefined ? "" : c.endLine && c.endLine > c.line ? `:${c.line}-${c.endLine}` : `:${c.line}`;
  return `${c.path}${range}${c.side === "old" ? " (old version)" : ""}`;
}

function quote(code: string): string[] {
  const lines = code.replace(/\s+$/, "").split("\n");
  if (lines.length === 1 && lines[0].trim() === "") return [];
  const shown = lines.slice(0, QUOTED_LINES).map((l) => `> ${l.replace(/\s+$/, "")}`.trimEnd());
  if (lines.length > QUOTED_LINES) shown.push("> …");
  return shown;
}

/** In reading order: by file, then by line. */
export function sortComments(comments: readonly ReviewComment[]): ReviewComment[] {
  return [...comments].sort(
    (a, b) =>
      a.path.localeCompare(b.path) ||
      (a.side === b.side ? 0 : a.side === "old" ? -1 : 1) ||
      (a.line ?? 0) - (b.line ?? 0),
  );
}

/** Every comment as one message, each under the lines it's about. */
export function reviewPrompt(comments: readonly ReviewComment[]): string {
  const saved = sortComments(comments.filter((c) => c.body.trim() !== ""));
  const intro =
    saved.length === 1
      ? "I reviewed your changes and left a comment. Please address it:"
      : `I reviewed your changes and left ${saved.length} comments. Please address each one:`;
  const blocks = saved.map((c) => [where(c), ...quote(c.code), c.body.trim()].join("\n"));
  return [intro, ...blocks].join("\n\n");
}
