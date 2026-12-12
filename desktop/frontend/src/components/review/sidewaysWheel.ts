import type * as monacoNs from "monaco-editor";

// The stack's editors leave the wheel to the page (scrollbar.handleMouseWheel
// off), so a sideways scroll pans the side under the pointer here; an upright
// one goes on to the stack.
export function panSidewaysOnWheel(
  host: HTMLElement,
  editor: monacoNs.editor.IStandaloneDiffEditor,
): void {
  host.addEventListener(
    "wheel",
    (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey || e.metaKey) return;
      const side = [editor.getModifiedEditor(), editor.getOriginalEditor()].find((ed) =>
        ed.getDomNode()?.contains(e.target as Node),
      );
      if (!side) return;
      const before = side.getScrollLeft();
      side.setScrollLeft(before + e.deltaX);
      if (side.getScrollLeft() !== before) e.preventDefault();
    },
    { passive: false },
  );
}
