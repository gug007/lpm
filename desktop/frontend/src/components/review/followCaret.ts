import type * as monacoNs from "monaco-editor";

const MARGIN_PX = 40;

// The stack scrolls, never the editors in it, so a caret moved by the keyboard
// or by find would walk off the screen: scroll the stack to keep it in view,
// below the file's sticky header. A click already lands where the user is
// looking, and a caret carried along by an edit to the file (an agent writing
// it) must not pull the view back to it. Page Up and Down move by the stack's
// screen, not by the editor's own height.
export function followCaret(
  monaco: typeof monacoNs,
  editor: monacoNs.editor.IStandaloneDiffEditor,
  scroller: () => HTMLElement | null,
  onScrolled: () => void,
): monacoNs.IDisposable {
  let raf = 0;
  // Where on the screen a paged caret should come back to.
  let pagedFrom: number | null = null;
  const caretTop = (side: monacoNs.editor.ICodeEditor) => {
    const position = side.getPosition();
    const node = side.getDomNode();
    const at = position && side.getScrolledVisiblePosition(position);
    return node && at ? { top: node.getBoundingClientRect().top + at.top, height: at.height, node } : null;
  };
  const follow = (side: monacoNs.editor.ICodeEditor) => {
    raf = 0;
    const from = pagedFrom;
    pagedFrom = null;
    const c = scroller();
    const caret = caretTop(side);
    if (!c || !caret || !side.hasWidgetFocus()) return;
    const view = c.getBoundingClientRect();
    const header = caret.node.closest("[data-path]")?.firstElementChild?.getBoundingClientRect().height ?? 0;
    const min = view.top + header + MARGIN_PX;
    const max = view.bottom - MARGIN_PX - caret.height;
    const want = Math.max(min, Math.min(max, from ?? caret.top));
    const delta = caret.top - want;
    if (Math.abs(delta) < 1) return;
    c.scrollTop += delta;
    onScrolled();
  };
  const { KeyCode } = monaco;
  const { ContentFlush, RecoverFromMarkers } = monaco.editor.CursorChangeReason;
  const page = (side: monacoNs.editor.ICodeEditor, e: monacoNs.IKeyboardEvent) => {
    const down = e.keyCode === KeyCode.PageDown;
    if ((!down && e.keyCode !== KeyCode.PageUp) || e.ctrlKey || e.metaKey || e.altKey) return;
    const c = scroller();
    if (!c) return;
    const lineHeight = side.getOption(monaco.editor.EditorOption.lineHeight);
    const lines = Math.max(1, Math.floor(c.clientHeight / lineHeight) - 3);
    e.preventDefault();
    e.stopPropagation();
    pagedFrom = caretTop(side)?.top ?? null;
    side.trigger("keyboard", "cursorMove", {
      to: down ? "down" : "up",
      by: "wrappedLine",
      value: lines,
      select: e.shiftKey,
    });
  };
  const subs = [editor.getOriginalEditor(), editor.getModifiedEditor()].flatMap((side) => [
    side.onDidChangeCursorPosition((e) => {
      if (e.source === "mouse" || e.reason === ContentFlush || e.reason === RecoverFromMarkers) return;
      if (raf) return;
      raf = requestAnimationFrame(() => follow(side));
    }),
    side.onKeyDown((e) => page(side, e)),
  ]);
  return {
    dispose: () => {
      if (raf) cancelAnimationFrame(raf);
      subs.forEach((s) => s.dispose());
    },
  };
}
