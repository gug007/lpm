// How far an item is from the middle of the box it scrolls in.
export function offCenter(box: Element, item: Element): { x: number; y: number } {
  const outer = box.getBoundingClientRect();
  const inner = item.getBoundingClientRect();
  return {
    x: inner.left + inner.width / 2 - (outer.left + outer.width / 2),
    y: inner.top + inner.height / 2 - (outer.top + outer.height / 2),
  };
}
