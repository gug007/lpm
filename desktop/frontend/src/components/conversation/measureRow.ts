import { measureElement, type Virtualizer } from "@tanstack/react-virtual";

// A chat out of sight, in a project or a view behind this one, has no heights:
// its rows keep the ones they had, so it's still where the reader left it when
// it's back.
export function measureRow<S extends Element, R extends Element>(
  row: R,
  entry: ResizeObserverEntry | undefined,
  list: Virtualizer<S, R>,
): number {
  const size = measureElement(row, entry, list);
  if (size > 0 || list.scrollElement?.clientHeight !== 0) return size;
  const i = list.indexFromElement(row);
  return list.itemSizeCache.get(list.options.getItemKey(i)) ?? list.options.estimateSize(i);
}
