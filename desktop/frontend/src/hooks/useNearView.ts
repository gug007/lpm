import { useEffect, useState, type RefObject } from "react";

/** Whether `ref`'s element is within a screen of being visible in `root`, the
 *  element it scrolls in (null until that's there). */
export function useNearView(ref: RefObject<HTMLElement | null>, root: HTMLElement | null): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !root) return;
    const io = new IntersectionObserver((entries) => setNear(entries[entries.length - 1].isIntersecting), {
      root,
      rootMargin: "100% 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, root]);
  return near;
}
