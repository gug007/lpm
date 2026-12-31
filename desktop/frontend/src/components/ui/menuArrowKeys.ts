// The rows of one level of a menu: a submenu's panel (`data-submenu`), or the
// menu itself without the submenu open beside it. Small buttons beside a row
// (`data-menu-aux`) aren't rows of their own.
export function menuRows(level: HTMLElement | null): HTMLButtonElement[] {
  const buttons = level?.querySelectorAll<HTMLButtonElement>("button:not(:disabled):not([data-menu-aux])") ?? [];
  return Array.from(buttons).filter((button) => {
    const panel = button.closest("[data-submenu]");
    return !panel || panel === level || !level!.contains(panel);
  });
}

// Moves focus to the next or previous row of a menu, wrapping at its ends. Focus
// inside an open submenu stays in it.
export function stepMenuFocus(menu: HTMLElement | null, delta: 1 | -1): boolean {
  const panel = document.activeElement?.closest<HTMLElement>("[data-submenu]") ?? null;
  const items = menuRows(panel && menu?.contains(panel) ? panel : menu);
  if (items.length === 0) return false;
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  const next = index === -1 ? (delta === 1 ? 0 : items.length - 1) : (index + delta + items.length) % items.length;
  items[next].focus();
  return true;
}

// A field in a menu keeps its own arrow keys.
export function inMenuField(target: EventTarget | null): boolean {
  return !!(target as Element | null)?.closest?.("input, select, textarea, [contenteditable]");
}
