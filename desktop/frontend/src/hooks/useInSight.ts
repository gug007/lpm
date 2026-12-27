import { useCallback, useRef, useState } from "react";

/** Whether an element is scrolled into view, for what only has to move while it's seen. */
export function useInSight<T extends Element>(): [(el: T | null) => void, boolean] {
  const [seen, setSeen] = useState(true);
  const watching = useRef<IntersectionObserver | null>(null);
  const ref = useCallback((el: T | null) => {
    watching.current?.disconnect();
    watching.current = null;
    if (!el || typeof IntersectionObserver === "undefined") return;
    watching.current = new IntersectionObserver((entries) => setSeen(entries[entries.length - 1].isIntersecting));
    watching.current.observe(el);
  }, []);
  return [ref, seen];
}
