import { useEffect, useRef } from "react";
import { LINK_SOURCE, linkedTo } from "../boardHoverLink";
import { useEventListener } from "./useEventListener";

const LINKED = "data-linked";

/** While the board is up, a card under the pointer lights its row in the
 *  sidebar and a sidebar row lights its card. Marks the elements directly, so a
 *  hover redraws nothing but them, and never scrolls either side. */
export function useBoardHoverLink(enabled: boolean): void {
  const source = useRef<HTMLElement | null>(null);
  const lit = useRef<Element[]>([]);

  const light = (next: HTMLElement | null) => {
    if (next === source.current) return;
    for (const el of lit.current) el.removeAttribute(LINKED);
    source.current = next;
    lit.current = next ? linkedTo(next) : [];
    for (const el of lit.current) el.setAttribute(LINKED, "");
  };

  useEventListener(
    "pointerover",
    (e) => light(e.target instanceof Element ? e.target.closest<HTMLElement>(LINK_SOURCE) : null),
    document,
    enabled,
  );
  useEventListener("pointerout", (e) => !e.relatedTarget && light(null), document, enabled);
  useEffect(() => () => light(null), [enabled]);
}
