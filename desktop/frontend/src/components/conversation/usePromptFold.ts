import { useLayoutEffect, useRef, useState } from "react";

export const FOLD_LINES = 12;

// How many lines a prompt runs past its fold, counted in lines of its own
// text: none when it fits, or when folding would hide a single line.
export function usePromptFold() {
  const content = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const [hidden, setHidden] = useState(0);
  useLayoutEffect(() => {
    const el = content.current;
    const unit = line.current;
    if (!el || !unit) return;
    const measure = () => {
      const one = unit.getBoundingClientRect().height;
      if (!one) return;
      const over = Math.round(el.getBoundingClientRect().height / one) - FOLD_LINES;
      setHidden(over >= 2 ? over : 0);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { content, line, hidden };
}
