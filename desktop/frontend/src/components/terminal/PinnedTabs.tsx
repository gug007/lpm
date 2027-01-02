import type { ReactNode, Ref } from "react";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import { HELD_TABS_ATTR } from "../../hooks/useHiddenTabs";
import { StripDivider } from "./StripDivider";

interface PinnedTabsProps {
  ref: Ref<HTMLDivElement>;
  paneId: string;
  tabIds: string[];
  // Kept in place at the strip's start while the rest scrolls beside them.
  held: boolean;
  divided: boolean;
  children: ReactNode;
}

// The pinned tabs, ahead of a pane's other tabs. A sortable list of their own:
// dragging one moves it among them.
export function PinnedTabs({ ref, paneId, tabIds, held, divided, children }: PinnedTabsProps) {
  return (
    <SortableContext id={`${paneId}:pinned`} items={tabIds} strategy={horizontalListSortingStrategy}>
      <div
        ref={ref}
        {...{ [HELD_TABS_ATTR]: held || undefined }}
        className={`-ml-1 flex shrink-0 items-center gap-0.5 pl-1 ${
          held ? "sticky left-0 z-10 bg-[var(--terminal-header)]" : ""
        }`}
      >
        {children}
        {divided && <StripDivider />}
      </div>
    </SortableContext>
  );
}
