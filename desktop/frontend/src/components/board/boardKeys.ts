// Keys meant for what has focus: the terminal takes Esc and arrows as its own,
// and so do fields, menus and dialogs.
export function keysBelongElsewhere(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return true;
  const target = e.target instanceof Element ? e.target : null;
  if (target?.closest("input, textarea, select, [contenteditable], .xterm, .monaco-editor, [data-text-scope]"))
    return true;
  return document.querySelector("[data-context-menu], [data-modal-overlay]") !== null;
}
