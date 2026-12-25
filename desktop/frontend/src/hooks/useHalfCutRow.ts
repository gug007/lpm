import { useLayoutEffect, useRef, useState, type DependencyList } from "react";

// The height for a scrolling list, at most `limit`, that ends half-way through
// a row, so it's plain that there are more. Undefined when every row fits.
export function useHalfCutRow<T extends HTMLElement>(limit: number, deps: DependencyList) {
  const ref = useRef<T>(null);
  const [maxHeight, setMaxHeight] = useState<number>();
  useLayoutEffect(() => {
    const list = ref.current;
    if (list) setMaxHeight(halfCutHeight(rowsOf(list), list.scrollHeight, limit));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { ref, maxHeight };
}

interface Row {
  top: number;
  height: number;
}

const rowsOf = (list: HTMLElement): Row[] =>
  Array.from(list.children as HTMLCollectionOf<HTMLElement>, (row) => ({
    top: row.offsetTop - list.offsetTop,
    height: row.offsetHeight,
  }));

export function halfCutHeight(rows: Row[], total: number, limit: number): number | undefined {
  if (total <= limit) return undefined;
  const middles = rows.map((row) => row.top + row.height / 2);
  return middles.findLast((middle) => middle <= limit);
}
