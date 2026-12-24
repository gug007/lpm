import { useRef, type ReactNode, type RefObject } from "react";
import { useDockScrollPadding } from "../hooks/useDockScrollPadding";
import { useWheelToList } from "../hooks/useWheelToList";
import type { AskDock } from "../sidebarAskDock";
import type { SidebarAgentRowsProps } from "./SidebarAgentRows";
import { SidebarDockedAsk } from "./SidebarDockedAsk";

interface SidebarAskDockProps {
  dock: AskDock;
  listRef: RefObject<HTMLElement | null>;
  /** The line for the other agents past this end, if any. */
  line: ReactNode;
  onNext: () => void;
  onFold: () => void;
  onUnfold: () => void;
  onOpenAgent: SidebarAgentRowsProps["onOpenAgent"];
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

/** One end of the project list, holding a question from past it. It covers the
 *  rows there and takes no room from the list: scrolled to, the question's own
 *  row slides in behind and the dock lets go of it. */
export function SidebarAskDock({ dock, listRef, line, onNext, onFold, onUnfold, onOpenAgent }: SidebarAskDockProps) {
  const ref = useRef<HTMLDivElement>(null);
  useDockScrollPadding(listRef, ref, dock.end);
  const onWheel = useWheelToList(listRef);
  return (
    <div
      ref={ref}
      role="group"
      aria-label={dock.end === "above" ? "Waiting for you, further up" : "Waiting for you, further down"}
      data-ask-dock={dock.end}
      onWheel={onWheel}
      className={`${FRAME_CLASS} ${END_CLASS[dock.end]}`}
    >
      <SidebarDockedAsk
        key={dock.ask.id}
        dock={dock}
        listRef={listRef}
        onNext={onNext}
        onFold={onFold}
        onUnfold={onUnfold}
        onOpenAgent={onOpenAgent}
      />
      {line}
    </div>
  );
}
