import { useLayoutEffect, useRef, useState, type RefObject } from "react";

const FIELD_NEEDS = 120;
// Widths are read in whole pixels. Unfolding for less than their rounding can
// add up to would fold right back, forever.
const ROUNDING = 2;

/** Whether the tools have to fold into a menu for the address field to keep a
 *  readable width. `contents` names what the tools show now: when it changes
 *  they get another try at fitting. */
export function useToolbarFold(
  fieldRef: RefObject<HTMLElement | null>,
  toolsRef: RefObject<HTMLElement | null>,
  contents: string,
): boolean {
  const [folded, setFolded] = useState(false);
  const spread = useRef(0);

  useLayoutEffect(() => setFolded(false), [contents]);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const measure = () => {
      const tools = toolsRef.current?.offsetWidth ?? 0;
      // Nothing is laid out while the tab is behind another.
      if (tools === 0) return;
      if (!folded) spread.current = tools;
      setFolded(field.offsetWidth + tools - spread.current < FIELD_NEEDS + (folded ? ROUNDING : 0));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(field);
    return () => observer.disconnect();
  }, [fieldRef, toolsRef, folded, contents]);

  return folded;
}
