import type * as monacoNs from "monaco-editor";

const FIND_HEIGHT_PX = 33;

type FindController = monacoNs.editor.IEditorContribution & {
  getState(): {
    isRevealed: boolean;
    onFindReplaceStateChange(listener: (e: { isRevealed: boolean }) => void): monacoNs.IDisposable;
  };
};

const sides = (editor: monacoNs.editor.IStandaloneDiffEditor) => [
  editor.getModifiedEditor(),
  editor.getOriginalEditor(),
];
const findOf = (side: monacoNs.editor.ICodeEditor) =>
  side.getContribution<FindController>("editor.contrib.findController");

// An editor in the stack draws a window taller than the screen (editorWindow),
// so its find box would open at the window's top, off screen. While it is open
// it sits at `top`, the top of what shows of the editor (the lpm-stack-slot
// styles read it).
export function pinFindWidget(
  editor: monacoNs.editor.IStandaloneDiffEditor,
  top: number,
  height: number,
): void {
  for (const side of sides(editor)) {
    if (!findOf(side)?.getState().isRevealed) continue;
    const node = side.getDomNode()?.querySelector<HTMLElement>(".find-widget");
    if (!node) continue;
    const px = `${Math.round(Math.max(0, Math.min(height - FIND_HEIGHT_PX, top)))}px`;
    if (node.style.getPropertyValue("--lpm-find-top") !== px) {
      node.style.setProperty("--lpm-find-top", px);
    }
  }
}

// Calls `listener` when a find box opens, to pin it before it slides in.
export function onFindWidgetShown(
  editor: monacoNs.editor.IStandaloneDiffEditor,
  listener: () => void,
): monacoNs.IDisposable {
  const subs = sides(editor).flatMap((side) => {
    const state = findOf(side)?.getState();
    return state ? [state.onFindReplaceStateChange((e) => e.isRevealed && listener())] : [];
  });
  return { dispose: () => subs.forEach((s) => s.dispose()) };
}
