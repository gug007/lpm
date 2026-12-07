import { useCallback, useState } from "react";

// A tool's button and the gap after it.
const BUTTON = 28;
const GAP = 4;

// How many buttons the element `ref` goes on has room for.
export function useToolSlots() {
  const [slots, setSlots] = useState(Infinity);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const measure = () => setSlots(Math.floor((el.clientWidth + GAP) / (BUTTON + GAP)));
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    return () => sizes.disconnect();
  }, []);
  return { ref, slots };
}
