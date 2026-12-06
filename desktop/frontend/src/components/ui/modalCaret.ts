// WebKit types at the caret, wherever focus is: a caret left in an editor
// behind a dialog takes what's typed into the dialog, and focus with it.

function editorOf(node: Node | null | undefined): Element | null {
  const at = node instanceof Element ? node : node?.parentElement;
  return at?.closest('[contenteditable]:not([contenteditable="false"])') ?? null;
}

// The caret in an editor, kept so it can go back where it was.
export function editorCaret(): Range | null {
  const selection = document.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  return editorOf(range.startContainer) ? range.cloneRange() : null;
}

// Takes the caret out of an editor outside `dialog`.
export function clearCaretOutside(dialog: HTMLElement) {
  const selection = document.getSelection();
  if (!selection?.rangeCount) return;
  const editor = editorOf(selection.getRangeAt(0).startContainer);
  if (editor && !dialog.contains(editor)) selection.removeAllRanges();
}

// Puts a kept caret back, if it was in `into` and still is.
export function restoreCaret(range: Range | null, into: Element) {
  if (!range?.startContainer.isConnected || !into.contains(range.startContainer)) return;
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}
