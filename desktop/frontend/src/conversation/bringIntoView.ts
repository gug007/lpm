// Keeps a range clear of the scroller's edges, a third of the way down. True
// when it had to move.
export function bringIntoView(scroller: HTMLElement, range: Range, smooth = false): boolean {
  const at = range.getBoundingClientRect();
  const box = scroller.getBoundingClientRect();
  if (at.top >= box.top + 48 && at.bottom <= box.bottom - 48) return false;
  const by = at.top - box.top - box.height / 3;
  // More than a screen away it's gone to at once: the conversation draws the
  // rows on the way as they come, and each one coming out its own height would
  // stop a glide short.
  const glide = smooth && Math.abs(by) <= box.height;
  scroller.scrollBy({ top: by, behavior: glide ? "smooth" : "auto" });
  return true;
}
