import { useCallback, useEffect, useRef, type RefObject } from "react";

// Earlier entries are asked for while this many screens are still above the
// reader, so a fast scroll up doesn't wait at the top for them.
const AHEAD_SCREENS = 3;

// Also while the list is too short to scroll. Once for each first entry: after
// a failure, the button asks again.
export function useEarlierNearTop(
  scroller: RefObject<HTMLDivElement | null>,
  first: string | undefined,
  can: boolean,
  load: () => void,
) {
  const latest = useRef({ first, can, load });
  latest.current = { first, can, load };
  const tried = useRef<string | undefined>(undefined);

  const check = useCallback(() => {
    const el = scroller.current;
    const { first, can, load } = latest.current;
    if (!el || !can || !first || tried.current === first) return;
    if (el.clientHeight === 0 || el.scrollTop > el.clientHeight * AHEAD_SCREENS) return;
    tried.current = first;
    load();
  }, [scroller]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.addEventListener("scroll", check, { passive: true });
    return () => el.removeEventListener("scroll", check);
  }, [scroller, check]);

  useEffect(check, [check, can, first]);
}
