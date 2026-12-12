import type * as monacoNs from "monaco-editor";

export interface UnifiedSpot {
  // The new side's line to draw under.
  after: number;
  // The line was removed: it shows among the removed lines a unified diff draws
  // after that line, so the box goes just above them.
  removed: boolean;
}

// Where a line of the old side shows in a unified diff, which draws only the new
// side: a removed line, with the lines removed there; any other, as the line it
// became.
export function unifiedSpot(changes: readonly monacoNs.editor.ILineChange[], line: number): UnifiedSpot {
  let shift = 0;
  for (const c of changes) {
    // Monaco marks an empty side with 0 for its end and, for its start, the line
    // the change comes after.
    if (c.originalEndLineNumber === 0) {
      if (c.originalStartLineNumber >= line) break;
      shift += c.modifiedEndLineNumber - c.modifiedStartLineNumber + 1;
      continue;
    }
    if (line < c.originalStartLineNumber) break;
    const deleted = c.modifiedEndLineNumber === 0;
    if (line <= c.originalEndLineNumber) {
      return { after: deleted ? c.modifiedStartLineNumber : c.modifiedStartLineNumber - 1, removed: true };
    }
    const added = deleted ? 0 : c.modifiedEndLineNumber - c.modifiedStartLineNumber + 1;
    shift += added - (c.originalEndLineNumber - c.originalStartLineNumber + 1);
  }
  return { after: line + shift, removed: false };
}
