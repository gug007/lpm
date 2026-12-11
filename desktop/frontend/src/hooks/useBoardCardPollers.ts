import { useMemo } from "react";
import { beyondSidebar } from "../boardCardLayout";
import type { BoardCard } from "../boardModel";
import type { SidebarRowLayout } from "../sidebarRowLayout";
import { useRowCiPoller } from "./useRowCiPoller";
import { useRowPortsPoller } from "./useRowPortsPoller";
import { useRowFetchLayout } from "./useSidebarRowLayout";

/** Looks up the pull requests and ports the cards show and the sidebar's rows
 *  don't, for the projects on the board while it shows any. The sidebar's own
 *  rounds cover the rest, and useBoardRowStats the line counts. */
export function useBoardCardPollers(cards: readonly BoardCard[], row: SidebarRowLayout): void {
  const sidebar = useRowFetchLayout();
  const none = cards.length === 0;
  const extra = useMemo(() => beyondSidebar(none ? { ...row, lines: [] } : row, sidebar), [none, row, sidebar]);
  const projects = useMemo(() => [...new Map(cards.map((c) => [c.project.name, c.project])).values()], [cards]);
  useRowCiPoller(projects, extra);
  useRowPortsPoller(projects, extra);
}
