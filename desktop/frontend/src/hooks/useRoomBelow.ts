import { useLayoutEffect, useState, type RefObject } from "react";

const MARGIN = 12;

/** How tall a menu hanging `gap` under its parent element can be before it
 *  would leave the window. */
export function useRoomBelow(menu: RefObject<HTMLElement | null>, gap: number): number | undefined {
  const [room, setRoom] = useState<number>();
  useLayoutEffect(() => {
    const measure = () => {
      // The parent, not the menu: that one is still scaling in.
      const bottom = menu.current?.parentElement?.getBoundingClientRect().bottom;
      if (bottom !== undefined) setRoom(Math.max(0, window.innerHeight - bottom - gap - MARGIN));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [menu, gap]);
  return room;
}
