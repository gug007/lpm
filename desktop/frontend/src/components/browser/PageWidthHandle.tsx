import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type RefObject } from "react";
import { interfaceZoom } from "../../interfaceZoom";
import { useBrowserWidths } from "../../store/browserWidths";
import { draggedWidth } from "./pageWidth";

const STEP = 10;

/** The strip beside a narrowed page: drag it, or use the arrow keys, for any
 *  width, and out to the pane's edge for the full one. It sits next to the page
 *  as nothing can be drawn over it. */
export function PageWidthHandle({ id, pageRef }: { id: string; pageRef: RefObject<HTMLElement | null> }) {
  const width = useBrowserWidths((s) => s.widths[id]);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  // How wide the page is now, and the most it has room for: less than its
  // width says when the pane is narrower.
  const measure = (handle: HTMLElement) => {
    const zoom = interfaceZoom();
    const page = pageRef.current?.getBoundingClientRect().width ?? 0;
    const area = handle.parentElement?.getBoundingClientRect().width ?? 0;
    return { from: page * zoom, room: (area - handle.getBoundingClientRect().width) * zoom, zoom };
  };
  const set = (next: number | null) => useBrowserWidths.getState().setWidth(id, next);

  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stop.current?.();
    const { from, room, zoom } = measure(e.currentTarget);
    const startX = e.clientX;
    let frame = 0;
    let next: number | null = from;
    const onMove = (ev: globalThis.MouseEvent) => {
      next = draggedWidth(from, (ev.clientX - startX) * zoom, room);
      // The handle goes once the page is full, so that waits for the release.
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        set(next ?? Math.floor(room));
      });
    };
    const finish = () => {
      stop.current = null;
      cancelAnimationFrame(frame);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
    const onUp = () => {
      finish();
      if (next !== from) set(next);
    };
    stop.current = finish;
    document.body.style.userSelect = "none";
    document.body.style.cursor = "ew-resize";
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!way) return;
    e.preventDefault();
    const { from, room } = measure(e.currentTarget);
    set(draggedWidth(from, (way * STEP) / 2, room));
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Page width"
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to change the page's width"
      onMouseDown={onMouseDown}
      onKeyDown={onKeyDown}
      className="group flex w-2.5 shrink-0 cursor-ew-resize items-center justify-center outline-none"
    >
      <span className="h-10 w-1 rounded-full bg-[var(--text-muted)]/50 transition-colors group-hover:bg-[var(--accent-cyan)] group-focus-visible:bg-[var(--accent-cyan)]" />
    </div>
  );
}
