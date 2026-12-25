import { type RefObject, useEffect, useLayoutEffect } from "react";
import { fitTitle } from "./titleFit";

// Keeps the header's title fitted beside its buttons: when what it says changes
// (`content`), and when either's width does, as the two share the row.
export function useTitleFit(
  titleRef: RefObject<HTMLElement | null>,
  besideRef: RefObject<HTMLElement | null>,
  content: string,
) {
  useLayoutEffect(() => {
    if (titleRef.current) fitTitle(titleRef.current);
  }, [titleRef, content]);

  useEffect(() => {
    const title = titleRef.current;
    const beside = besideRef.current;
    if (!title || !beside) return;
    const observer = new ResizeObserver(() => fitTitle(title));
    observer.observe(title);
    observer.observe(beside);
    return () => observer.disconnect();
  }, [titleRef, besideRef, content]);
}
