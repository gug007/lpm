import { type DependencyList, type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

// How much of a scrolling strip its first group may hold in place, in px: all of
// the group while that is less than half the strip, else nothing, so the rest
// always has room to scroll.
export function useHeldWidth(
  stripRef: RefObject<HTMLElement | null>,
  groupRef: RefObject<HTMLElement | null>,
  deps: DependencyList,
): number {
  const [held, setHeld] = useState(0);

  const measure = useCallback(() => {
    const strip = stripRef.current?.clientWidth ?? 0;
    const group = groupRef.current?.offsetWidth ?? 0;
    setHeld(group * 2 < strip ? group : 0);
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
