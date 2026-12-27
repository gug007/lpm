import { type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

// A header button and the gap after it (IconBtn).
export const HEADER_BUTTON_PX = 24;

// What the tabs keep before the header's buttons fold away: enough to read the
// open tab's name beside an edge of its neighbours.
export const TABS_ROOM_PX = 170;

/** Whether the buttons have to go into the menu for the tabs to keep their room.
 *  `room` is what the tabs and + have now, `buttons` what the folding buttons
 *  take or would take. */
export function headerFolds(at: { room: number; folded: boolean; buttons: number; tabs: number; add: number }): boolean {
  const room = at.folded ? at.room - at.buttons : at.room;
  return room < Math.min(at.tabs, TABS_ROOM_PX) + at.add;
}

// Watches a pane header: `tabsRef` is the box the tab strip and + share, which
// takes all the header's other buttons leave, and `stripRef` the strip itself.
export function useFoldedHeader(
  tabsRef: RefObject<HTMLElement | null>,
  stripRef: RefObject<HTMLElement | null>,
  buttons: number,
): boolean {
  const [folded, setFolded] = useState(false);
  const measure = useCallback(() => {
    const box = tabsRef.current;
    const strip = stripRef.current;
    // Hidden, so nothing measures; it keeps what it had until it shows again.
    if (!box || !strip || box.clientWidth === 0) return;
    setFolded((now) =>
      headerFolds({
        room: box.clientWidth,
        folded: now,
        buttons: buttons * HEADER_BUTTON_PX,
        tabs: strip.scrollWidth,
        add: HEADER_BUTTON_PX,
      }),
    );
  }, [tabsRef, stripRef, buttons]);

  useLayoutEffect(measure, [measure]);
  useEffect(() => {
    const box = tabsRef.current;
    const strip = stripRef.current;
    if (!box || !strip) return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [measure, tabsRef, stripRef]);

  return folded && buttons > 0;
}
