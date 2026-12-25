// Moves focus to the next or previous row of a menu, wrapping at its ends.
// Small buttons beside a row (`data-menu-aux`) aren't rows of their own.
export function stepMenuFocus(menu: HTMLElement | null, delta: 1 | -1): boolean {
  const items = Array.from(menu?.querySelectorAll<HTMLButtonElement>("button:not(:disabled):not([data-menu-aux])") ?? []);
  if (items.length === 0) return false;
  const index = items.indexOf(document.activeElement as HTMLButtonElement);
  const next = index === -1 ? (delta === 1 ? 0 : items.length - 1) : (index + delta + items.length) % items.length;
  items[next].focus();
  return true;
}
