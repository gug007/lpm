// Keeps a range clear of the scroller's edges, a third of the way down. True
// when it had to move.
export function bringIntoView(scroller: HTMLElement, range: Range, smooth = false): boolean {
  const at = range.getBoundingClientRect();
  const box = scroller.getBoundingClientRect();
  if (at.top >= box.top + 48 && at.bottom <= box.bottom - 48) return false;
  scroller.scrollBy({ top: at.top - box.top - box.height / 3, behavior: smooth ? "smooth" : "auto" });
  return true;
}
