import { useMemo } from "react";
import { boardCards, boardProjects, type BoardCard, type BoardScope } from "../boardModel";
import { originalProjectName } from "../projectOriginal";
import { useAppStore } from "../store/app";
import { useBoard } from "../store/board";
import { listedProjects } from "../store/openedArchive";
import type { ProjectInfo } from "../types";
import { useAgentsByProject } from "./useAgentsByProject";

interface BoardCards {
  cards: BoardCard[];
  idle: ProjectInfo[];
  /** The original whose duplicates the board can be scoped to: that of the
   *  project the board was opened from. Null if none was selected then. */
  family: ProjectInfo | null;
  /** The scope the board covers: all projects while there's no family. */
  scope: BoardScope;
}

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
  return useMemo(() => {
    const { cards, idle } = boardCards(inScope, (name) => agentsByProject.get(name) ?? [], sort);
    return { cards, idle, family, scope };
  }, [inScope, agentsByProject, sort, family, scope]);
}
