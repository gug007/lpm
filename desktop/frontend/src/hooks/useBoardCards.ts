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
  /** The original whose duplicates the board can be scoped to: the selected
   *  project's. Null with nothing selected. */
  family: ProjectInfo | null;
  /** The scope the board covers: all projects while there's no family. */
  scope: BoardScope;
}

/** The board's cards, in its scope and order, read from the same agent rows the
 *  sidebar lists. */
export function useBoardCards(): BoardCards {
  const projects = useAppStore((s) => s.projects);
  const selected = useAppStore((s) => s.selected);
  const chosen = useBoard((s) => s.scope);
  const sort = useBoard((s) => s.sort);
  const listed = useMemo(() => listedProjects(projects), [projects]);
  const family = useMemo(() => {
    if (!selected) return null;
    const name = originalProjectName(selected, listed);
    return listed.find((p) => p.name === name) ?? null;
  }, [listed, selected]);
  const scope = family ? chosen : "all";
  const inScope = useMemo(() => boardProjects(listed, family?.name ?? null, scope), [listed, family, scope]);
  const agentsByProject = useAgentsByProject(inScope);
  return useMemo(() => {
    const { cards, idle } = boardCards(inScope, (name) => agentsByProject.get(name) ?? [], sort);
    return { cards, idle, family, scope };
  }, [inScope, agentsByProject, sort, family, scope]);
}
