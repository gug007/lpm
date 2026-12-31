import { rowParent } from "../../settings-registry";

const FLASH_MS = 1500;
// The page holding the row may still be drawing when this is asked.
const MAX_FRAMES = 30;
// How long the row itself is waited for before its parent will do.
const PARENT_AFTER_FRAMES = 12;

const rowElement = (id: string) => document.querySelector<HTMLElement>(`[data-settings-row="${id}"]`);

// The row, or while it isn't drawn the nearest one above it that is.
function drawnRow(id: string): HTMLElement | null {
  for (let at: string | undefined = id; at; at = rowParent(at)) {
    const el = rowElement(at);
    if (el) return el;
  }
  return null;
}

// Scrolls to a Settings row and flashes it, as a search result does, once the
// page it is on has drawn. A row that isn't drawn right now, like one whose
// switch is off, leads to its parent instead. A row that is a button to a form
// (data-settings-opens) opens it.
export function revealSettingsRow(id: string): void {
  let frames = 0;
  const look = () => {
    const el = frames < PARENT_AFTER_FRAMES ? rowElement(id) : drawnRow(id);
    if (!el) {
      if (++frames < MAX_FRAMES) requestAnimationFrame(look);
      return;
    }
    const fold = el.closest("details");
    if (fold) fold.open = true;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("settings-search-flash");
    window.setTimeout(() => el.classList.remove("settings-search-flash"), FLASH_MS);
    if (el.matches('[data-settings-opens][aria-expanded="false"]')) el.click();
  };
  requestAnimationFrame(look);
}
