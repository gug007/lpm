import { useCallback, useContext, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import type { ReviewComment } from "../../reviewComments";
import { useReviewComments } from "../../store/reviewComments";
import type { DiffRow } from "../diffRows";
import { lastCodeLine } from "../review/commentLine";
import { ConversationScopeContext } from "./conversationScope";

type CodeRow = Extract<DiffRow, { kind: "code" }>;

const NONE: readonly ReviewComment[] = [];

function rowAnchor(row: CodeRow): { side: ReviewComment["side"]; line: number | null } {
  return row.type === "del" ? { side: "old", line: row.oldNo } : { side: "new", line: row.newNo };
}

const anchorKey = (side: ReviewComment["side"], line: number) => `${side}:${line}`;

// A comment left on the file itself is numbered as it is now: it's under a line of
// an edit's diff only when that says the same.
function isOn(row: CodeRow, comment: ReviewComment): boolean {
  if (comment.edit !== undefined) return true;
  return lastCodeLine(comment) === row.text.trimEnd();
}

const NO_IDS: readonly string[] = [];

// The line comments on the diff of one `edit` of a file in a conversation, by the
// row each sits under, and the way to start one on a row. Null where the diff takes none.
export function useDiffComments(path: string | undefined, edit: string | undefined) {
  const scope = useContext(ConversationScopeContext);
  const takes = path && edit !== undefined && scope;
  const project = takes ? scope.projectName : "";
  const file = takes ? scope.relative(path) : "";
  const list = useReviewComments(
    useShallow((s) =>
      (s.byProject[project] ?? NONE).filter((c) => c.path === file && (c.edit === undefined || c.edit === edit)),
    ),
  );
  const anchored = useMemo(() => {
    const at = new Map<string, ReviewComment[]>();
    for (const c of list) {
      if (c.line === undefined) continue;
      const key = anchorKey(c.side, c.endLine ?? c.line);
      at.set(key, [...(at.get(key) ?? []), c]);
    }
    return at;
  }, [list]);
  /** The comments under the row; undefined on one that takes none. */
  const on = (row: DiffRow): readonly string[] | undefined => {
    if (row.kind !== "code") return undefined;
    const { side, line } = rowAnchor(row);
    if (line === null) return undefined;
    return anchored.get(anchorKey(side, line))?.filter((c) => isOn(row, c)).map((c) => c.id) ?? NO_IDS;
  };
  const start = useCallback(
    (row: DiffRow, within: Element) => {
      if (row.kind !== "code") return;
      const { side, line } = rowAnchor(row);
      if (line === null) return;
      useReviewComments.getState().start(project, { path: file, side, line, code: row.text, edit }, within);
    },
    [project, file, edit],
  );
  return project ? { project, on, start } : null;
}
