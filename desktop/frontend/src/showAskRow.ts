import { prefersReducedMotion } from "./hooks/usePrefersReducedMotion";
import { askRow, type SidebarAsk } from "./sidebarAskDock";

/** Scrolls the project list to `ask`'s own row, and returns it. */
export function showAskRow(list: HTMLElement | null, ask: SidebarAsk): HTMLElement | null {
  const row = list && askRow(list, ask);
  row?.scrollIntoView({ block: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  return row;
}
