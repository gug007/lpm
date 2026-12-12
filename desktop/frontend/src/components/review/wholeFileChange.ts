import type * as monacoNs from "monaco-editor";
import type { DiffModels } from "./reviewSource";

export type WholeFileChange = "added" | "deleted" | null;

// A file that is new or gone has nothing on one side to compare against, so the
// stack shows it as a single full-width column.
export function wholeFileChange(models: DiffModels): WholeFileChange {
  const original = models.original.getValueLength();
  const modified = models.modified.getValueLength();
  if (original === 0 && modified > 0) return "added";
  if (modified === 0 && original > 0) return "deleted";
  return null;
}

// Renders a new or deleted file full-width inline instead of wasting half the
// pane on an empty side. With an empty original the diff would otherwise paint
// the deleted-side gutter and a phantom removed line down the edge;
// renderIndicators off drops that gutter and showEmptyDecorations +
// useTrueInlineView drop the phantom line. A deleted file's empty modified side
// keeps one phantom inserted line, which the lpm-diff-deleted styles blank.
// Every mode is set explicitly, so an editor recycled across files never keeps
// the last one's.
export function showWholeFileChange(
  editor: monacoNs.editor.IStandaloneDiffEditor,
  host: HTMLElement,
  whole: WholeFileChange,
  sideBySide: boolean,
): void {
  const added = whole === "added";
  editor.updateOptions({
    renderSideBySide: !whole && sideBySide,
    renderIndicators: !whole,
    experimental: { useTrueInlineView: added, showEmptyDecorations: !added },
  });
  // The empty original can still leave a stray deleted-gutter cell painted (it
  // varies with hideUnchangedRegions' async passes); a new file has nothing
  // removed, so scope away the delete tint via this host class.
  host.classList.toggle("lpm-diff-added", added);
  host.classList.toggle("lpm-diff-deleted", whole === "deleted");
  // Inline view still renders the empty original's line-number gutter (a lone
  // "1"); a new file has no original lines to number, so collapse that column.
  editor.getOriginalEditor().updateOptions({
    lineNumbers: added ? "off" : "on",
    lineDecorationsWidth: added ? 0 : 10,
  });
}
