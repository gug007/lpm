import type { BoardCard } from "./boardModel";
import { useAppStore } from "./store/app";
import { useBoard } from "./store/board";
import { focusDetachedTerminal } from "./windowFocus";

/** Puts the tab on screen and says whether it was here: a project with a window
 *  of its own is answered there, since its terminals draw in that window. */
async function reveal(name: string, terminalId: string | null): Promise<boolean> {
  const app = useAppStore.getState();
  if (app.detached.has(name) && (await app.focusDetachedProject(name))) {
    if (terminalId) focusDetachedTerminal(name, terminalId);
    return false;
  }
  if (terminalId) app.focusProjectTerminal(name, terminalId);
  else app.selectProject(name);
  return true;
}

/** The card's chat over the board, as its project's own view on that tab. */
export async function openBoardChat(card: BoardCard): Promise<void> {
  const name = card.project.name;
  const terminalId = card.agent.terminalId;
  if (!(await reveal(name, terminalId))) return;
  useAppStore.getState().setView("board");
  useBoard.getState().openChat({ key: card.key, project: name, terminalId });
}

/** Leaves the board for the card's project, on its tab. */
export async function openBoardCardFull(card: BoardCard): Promise<void> {
  useBoard.getState().closeChat();
  await reveal(card.project.name, card.agent.terminalId);
}

export function showBoard(): void {
  useBoard.getState().closeChat();
  useAppStore.getState().setView("board");
}

export function toggleBoard(): void {
  const app = useAppStore.getState();
  useBoard.getState().closeChat();
  app.setView(app.view === "board" ? "projects" : "board");
}
