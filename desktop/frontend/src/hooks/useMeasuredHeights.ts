import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

type MeasureRef = (el: HTMLElement | null) => void;

interface MeasuredHeights {
  /** By key, for the elements measured so far. */
  heights: ReadonlyMap<string, number>;
  /** The ref that measures an element under `key`, the same one every time. */
  measure: (key: string) => MeasureRef;
}

/** The heights of elements, kept as they resize, for a layout that places each
 *  one by those above it. A new size is drawn in the frame it comes in, so
 *  nothing placed by it overlaps for a frame. */
export function useMeasuredHeights(): MeasuredHeights {
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map());
  const observer = useRef<ResizeObserver | null>(null);
  const keyOf = useRef(new Map<Element, string>());
  const refs = useRef(new Map<string, MeasureRef>());

  useLayoutEffect(() => {
    const sizes = new ResizeObserver((entries) => {
      flushSync(() =>
        setHeights((prev) => {
          const live = new Set(keyOf.current.values());
          const next = new Map([...prev].filter(([key]) => live.has(key)));
          let changed = next.size !== prev.size;
          for (const entry of entries) {
            const key = keyOf.current.get(entry.target);
            if (key === undefined) continue;
            const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.target.getBoundingClientRect().height;
            if (next.get(key) === height) continue;
            next.set(key, height);
            changed = true;
          }
          return changed ? next : prev;
        }),
      );
    });
    for (const el of keyOf.current.keys()) sizes.observe(el);
    observer.current = sizes;
    return () => {
      sizes.disconnect();
      observer.current = null;
    };
  }, []);

  const measure = useCallback((key: string) => {
    const known = refs.current.get(key);
    if (known) return known;
    let held: Element | null = null;
    const ref: MeasureRef = (el) => {
      if (held) {
        observer.current?.unobserve(held);
        keyOf.current.delete(held);
      }
      held = el;
      if (el) {
        keyOf.current.set(el, key);
        observer.current?.observe(el);
      } else if (refs.current.get(key) === ref) {
        refs.current.delete(key);
      }
    };
    refs.current.set(key, ref);
    return ref;
  }, []);

  return { heights, measure };
}
