import type { ReviewComment } from "../../reviewComments";

export const lastCodeLine = ({ code }: Pick<ReviewComment, "code">): string =>
  code.slice(code.lastIndexOf("\n") + 1).trimEnd();

// The line a comment goes under in a version of its file of `count` lines, the last it's
// about. One left on an agent's edit is numbered as the file was then, so it goes to the
// nearest line that still says the same.
export function commentLine(
  c: Pick<ReviewComment, "line" | "endLine" | "edit" | "code">,
  count: number,
  textAt: (line: number) => string,
): number {
  const line = Math.min(c.endLine ?? c.line ?? count, count);
  if (c.edit === undefined) return line;
  const words = lastCodeLine(c);
  const says = (at: number) => at >= 1 && at <= count && textAt(at).trimEnd() === words;
  for (let away = 0; away < count; away++) {
    if (says(line - away)) return line - away;
    if (says(line + away)) return line + away;
  }
  return line;
}
