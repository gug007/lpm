import { FOLDS_ATTR, foldedNames } from "./sidebarAgentEdges";

/** A board card or a sidebar agent row: what a hover links across. */
export const LINK_SOURCE = "[data-board-agent], [data-agent-row]";

const by = (name: string, value: string) => `[${name}="${CSS.escape(value)}"]`;
const all = (selector: string) => [...document.querySelectorAll(selector)];

// Its own row; else the row folding its project away (the project's own, a
// deck's parent, a folder, a paired computer); else, when only the list's
// fold of seen agents hides it, its project's row.
function rowsOf(project: string, agent: string): Element[] {
  const own = all(`${by("data-agent-rows", project)} ${by("data-agent-row", agent)}`);
  if (own.length > 0) return own;
  const folding = all(`[${FOLDS_ATTR}]`).filter((row) => foldedNames(row).includes(project));
  return folding.length > 0 ? folding : all(by("data-project-row", project));
}

/** Where a board card's agent shows in the sidebar, or a sidebar agent row's card. */
export function linkedTo(source: HTMLElement): Element[] {
  const { boardProject, boardAgent, agentRow } = source.dataset;
  if (boardAgent !== undefined) return rowsOf(boardProject!, boardAgent);
  const project = source.closest<HTMLElement>("[data-agent-rows]")?.dataset.agentRows;
  return project === undefined ? [] : all(`${by("data-board-project", project)}${by("data-board-agent", agentRow!)}`);
}
