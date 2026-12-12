import { useCallback, useContext, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import type { ReviewComment } from "../../reviewComments";
import { useReviewComments } from "../../store/reviewComments";
import type { DiffRow } from "../diffRows";
import { ConversationScopeContext } from "./conversationScope";

type CodeRow = Extract<DiffRow, { kind: "code" }>;

const NONE: readonly ReviewComment[] = [];

function rowAnchor(row: CodeRow): { side: ReviewComment["side"]; line: number | null } {
  return row.type === "del" ? { side: "old", line: row.oldNo } : { side: "new", line: row.newNo };
}

const anchorKey = (side: ReviewComment["side"], line: number) => `${side}:${line}`;

/** Where the row's comments sit in `anchored`; null on a row that takes none. */
export function commentKey(row: DiffRow): string | null {
  if (row.kind !== "code") return null;
  const { side, line } = rowAnchor(row);
  return line === null ? null : anchorKey(side, line);
}

// The line comments on one file's diff in a conversation, by the line each sits
// under, and the way to start one on a row. Null where the diff takes none.
export function useDiffComments(path: string | undefined) {
  const scope = useContext(ConversationScopeContext);
  const project = path && scope ? scope.projectName : "";
  const file = path && scope ? scope.relative(path) : "";
  const list = useReviewComments(useShallow((s) => (s.byProject[project] ?? NONE).filter((c) => c.path === file)));
  const anchored = useMemo(() => {
    const at = new Map<string, string[]>();
    for (const c of list) {
      if (c.line === undefined) continue;
      const key = anchorKey(c.side, c.endLine ?? c.line);
      at.set(key, [...(at.get(key) ?? []), c.id]);
    }
    return at;
  }, [list]);
  const start = useCallback(
    (row: DiffRow) => {
      if (row.kind !== "code") return;
      const { side, line } = rowAnchor(row);
      if (line !== null) useReviewComments.getState().start(project, { path: file, side, line, code: row.text });
    },
    [project, file],
  );
  return project ? { project, anchored, start } : null;
}
