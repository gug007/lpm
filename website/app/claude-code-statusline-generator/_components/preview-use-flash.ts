import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "./picker-motion";

export function useSegmentFlash<T extends HTMLElement>(
  segments: { id: string; text: string }[],
  color: string,
) {
  const ref = useRef<T>(null);
  const previous = useRef<Map<string, string> | null>(null);
  const signature = JSON.stringify(segments.map(({ id, text }) => [id, text]));

  useEffect(() => {
    const next = new Map<string, string>(JSON.parse(signature));
    const before = previous.current;
    previous.current = next;
    const root = ref.current;
    if (!before || !root) return;
    if (prefersReducedMotion()) return;
    next.forEach((text, id) => {
      if (before.get(id) === text) return;
      root.querySelector(`[data-seg="${id}"]`)?.animate(
        [{ backgroundColor: color }, { backgroundColor: "transparent" }],
        { duration: 600, easing: "ease-out" },
      );
    });
  }, [signature, color]);

  return ref;
}
