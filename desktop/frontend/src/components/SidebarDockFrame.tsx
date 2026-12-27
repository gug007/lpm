import { useRef, type ReactNode, type RefObject } from "react";
import { useDockScrollPadding } from "../hooks/useDockScrollPadding";
import { useWheelToList } from "../hooks/useWheelToList";
import type { ListEnd } from "../sidebarAskDock";

interface SidebarDockFrameProps {
  end: ListEnd;
  label: string;
  listRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}

// The list's own insets (`pl-2` and its 8px scrollbar), so a docked question
// lines up with the row it came from. It stops short of the other end, where a
// row or two, or the other dock folded, still show.
const FRAME_CLASS =
  "sidebar-ask-dock absolute inset-x-0 z-10 flex max-h-[calc(100%-72px)] flex-col border-[var(--border)] bg-[var(--bg-sidebar)] px-2";
const END_CLASS = {
  above: "top-0 border-b shadow-[0_8px_16px_-10px_rgba(0,0,0,0.35)]",
  below: "bottom-0 border-t shadow-[0_-8px_16px_-10px_rgba(0,0,0,0.35)]",
};

/** One end of the project list, holding what needs the user from past it. It
 *  covers the rows there and takes no room from the list: scrolled to, the
 *  agent's own row slides in behind and the dock lets go of it. */
export function SidebarDockFrame({ end, label, listRef, children }: SidebarDockFrameProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDockScrollPadding(listRef, ref, end);
  const onWheel = useWheelToList(listRef);
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      data-ask-dock={end}
      onWheel={onWheel}
      className={`${FRAME_CLASS} ${END_CLASS[end]}`}
    >
      {children}
    </div>
  );
}
