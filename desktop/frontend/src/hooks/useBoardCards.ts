import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { boardCards, boardProjects, endedAgentTabs, type BoardCard, type BoardScope } from "../boardModel";
import { originalProjectName } from "../projectOriginal";
import { useAppStore } from "../store/app";
import { useBoard } from "../store/board";
import { listedProjects } from "../store/openedArchive";
import { useTerminalTargets } from "../store/terminalTargets";
import type { ProjectInfo } from "../types";
import { useAgentsByProject } from "./useAgentsByProject";

interface BoardCards {
  cards: BoardCard[];
  /** Nothing is at work in the family, so the cards are the other projects'. */
  elsewhere: boolean;
  /** The original whose duplicates the board can be scoped to: that of the
   *  project the board was opened from. Null if none was selected then. */
  family: ProjectInfo | null;
  /** The scope the board covers: all projects while there's no family. */
  scope: BoardScope;
}

const NO_PROJECTS: ProjectInfo[] = [];

/** The board's cards, in its scope and order, read from the same agent rows the
 *  sidebar lists. */
export function useBoardCards(): BoardCards {
  const projects = useAppStore((s) => s.projects);
  const selected = useAppStore((s) => s.selected);
  const home = useBoard((s) => s.home);
  const chosen = useBoard((s) => s.scope);
  const sort = useBoard((s) => s.sort);
  const listed = useMemo(() => listedProjects(projects), [projects]);
  const family = useMemo(() => {
    if (!home) return null;
    // Renamed or removed while the board is open: go by the selection instead.
    const from = listed.some((p) => p.name === home) ? home : selected;
    if (!from) return null;
    const name = originalProjectName(from, listed);
    return listed.find((p) => p.name === name) ?? null;
  }, [listed, home, selected]);
  const scope = family ? chosen : "all";
  const inScope = useMemo(() => boardProjects(listed, family?.name ?? null, scope), [listed, family, scope]);
  const agentsByProject = useAgentsByProject(inScope);
  // By its contents: tabs are published anew on every label change, and a new
  // set would rebuild every card.
  const ended = useTerminalTargets(useShallow((s) => endedAgentTabs(s.byProject)));
  const cards = useMemo(
    () => boardCards(inScope, (name) => agentsByProject.get(name) ?? [], sort, ended),
    [inScope, agentsByProject, sort, ended],
  );
  const others = useMemo(() => {
    if (cards.length > 0 || scope === "all") return NO_PROJECTS;
    const own = new Set(inScope.map((p) => p.name));
    return listed.filter((p) => !own.has(p.name));
  }, [cards, scope, inScope, listed]);
  const agentsOfOthers = useAgentsByProject(others);
  return useMemo(() => {
    const elsewhere = boardCards(others, (name) => agentsOfOthers.get(name) ?? [], sort, ended);
    return elsewhere.length > 0
      ? { cards: elsewhere, elsewhere: true, family, scope }
      : { cards, elsewhere: false, family, scope };
  }, [cards, others, agentsOfOthers, sort, ended, family, scope]);
}
