import type { BoardCard } from "./boardModel";
import { useAppStore } from "./store/app";
import { useBoard } from "./store/board";
import { focusDetachedTerminal } from "./windowFocus";

/** Answers a project that has a window of its own there, since its terminals
 *  draw in that window. False when it's shown in this one. */
async function shownInOwnWindow(name: string, terminalId: string | null): Promise<boolean> {
  if (!(await useAppStore.getState().focusDetachedProject(name))) return false;
  if (terminalId) focusDetachedTerminal(name, terminalId);
  return true;
}

const detached = (name: string) => useAppStore.getState().detached.has(name);

function selectTab(name: string, terminalId: string | null): void {
  const app = useAppStore.getState();
  if (terminalId) app.focusProjectTerminal(name, terminalId);
  else app.selectProject(name);
}

/** The card's chat over the board, as its project's own view on that tab. */
export async function openBoardChat(card: BoardCard): Promise<void> {
  const name = card.project.name;
  const terminalId = card.agent?.terminalId ?? null;
  if (detached(name) && (await shownInOwnWindow(name, terminalId))) return;
  // Selecting leaves the board. Nothing may wait before coming back to it, or
  // the board is drawn again from nothing under the chat.
  selectTab(name, terminalId);
  useAppStore.getState().setView("board");
  useBoard.getState().openChat({ key: card.key, project: name, terminalId });
}

/** Leaves the board for the card's project, on its tab. */
export async function openBoardCardFull(card: BoardCard): Promise<void> {
  const name = card.project.name;
  const terminalId = card.agent?.terminalId ?? null;
  useBoard.getState().closeChat();
  if (detached(name) && (await shownInOwnWindow(name, terminalId))) return;
  selectTab(name, terminalId);
}

export function showBoard(): void {
  const app = useAppStore.getState();
  const board = useBoard.getState();
  board.closeChat();
  if (app.view === "board") return;
  board.setHome(app.selected);
  app.setView("board");
}

/** Shows the board, or goes back from it. With a chat open over the board it
 *  closes the chat alone, as Esc can't while the terminal has it and ⌘W
 *  closes the tab inside it. */
export function toggleBoard(): void {
  const app = useAppStore.getState();
  if (app.view !== "board") return showBoard();
  const board = useBoard.getState();
  if (board.chat) return board.closeChat();
  app.setView("projects");
}
