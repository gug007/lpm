import { type DependencyList, type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

// Whether a scrolling strip holds one of its groups in place at its start: while
// the group takes less than half the strip, so the rest always has room to scroll.
export function useHeldGroup(
  stripRef: RefObject<HTMLElement | null>,
  groupRef: RefObject<HTMLElement | null>,
  deps: DependencyList,
): boolean {
  const [held, setHeld] = useState(false);

  const measure = useCallback(() => {
    const strip = stripRef.current?.clientWidth ?? 0;
    // Hidden with its project: the last answer will do until it shows again.
    if (strip === 0) return;
    const group = groupRef.current?.offsetWidth ?? 0;
    setHeld(group > 0 && group * 2 < strip);
  }, [stripRef, groupRef]);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    if (groupRef.current) observer.observe(groupRef.current);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, stripRef, groupRef, ...deps]);

  useLayoutEffect(() => {
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps]);

  return held;
}
