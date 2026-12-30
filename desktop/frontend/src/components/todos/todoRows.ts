export const rowsOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>("[data-todo-id]")];

export const rowOf = (el: Element) => el.closest<HTMLElement>("[data-todo-id]");

export const focusRow = (row: HTMLElement | undefined) => row?.querySelector<HTMLElement>("[data-todo-focus]")?.focus();

// Changing the list can take the focused row out of it: once the change lands,
// focus goes back to that row, or the one now in its place — unless it has moved
// on elsewhere meanwhile.
export function refocusAfter(list: HTMLElement, done: Promise<unknown>, id: string, index: number): void {
  void done.finally(() =>
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active && active !== document.body && !list.contains(active)) return;
      const rows = rowsOf(list);
      focusRow(rows.find((r) => r.dataset.todoId === id) ?? rows[Math.min(index, rows.length - 1)]);
    }),
  );
}
