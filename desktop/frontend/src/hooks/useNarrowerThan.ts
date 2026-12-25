import { useLayoutEffect, useState, type RefObject } from "react";

// Measured rather than a container query: an older WebKit makes a container the
// containing block of anything fixed in it, such as a menu.
export function useNarrowerThan(ref: RefObject<HTMLElement | null>, px: number): boolean {
  const [narrower, setNarrower] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      // Off screen it has no width to go by, so it stays as it was.
      const width = element.clientWidth;
      if (width > 0) setNarrower(width < px);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, px]);
  return narrower;
}
