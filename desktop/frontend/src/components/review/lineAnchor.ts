import type * as monacoNs from "monaco-editor";

type Side = Pick<monacoNs.editor.ICodeEditor, "getModel" | "getTopForLineNumber">;

// The line drawn at content offset `y`: the last one whose top is at or above it.
export function lineAt(side: Side, y: number): number {
  const model = side.getModel();
  if (!model) return 0;
  let lo = 1;
  let hi = model.getLineCount();
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (side.getTopForLineNumber(mid) <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface LineAnchor {
  // How far the content must scroll for the held line to sit where it did,
  // when the top of the screen is now at content offset `y`.
  shift(y: number): number;
  dispose(): void;
}

// Holds the line at content offset `y` through edits to the file: a tracked
// range follows it as lines are added or removed above it.
export function anchorLine(side: Side, y: number): LineAnchor | null {
  const model = side.getModel();
  const line = lineAt(side, y);
  if (!model || line < 1) return null;
  const offset = y - side.getTopForLineNumber(line);
  const [id] = model.deltaDecorations(
    [],
    [
      {
        range: { startLineNumber: line, startColumn: 1, endLineNumber: line, endColumn: 1 },
        options: { stickiness: 1 /* NeverGrowsWhenTypingAtEdges */ },
      },
    ],
  );
  return {
    shift: (now) => {
      const range = model.isDisposed() ? null : model.getDecorationRange(id);
      return range ? side.getTopForLineNumber(range.startLineNumber) + offset - now : 0;
    },
    dispose: () => {
      if (!model.isDisposed()) model.deltaDecorations([id], []);
    },
  };
}
