import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { errorText } from "./errorText";
import { toast } from "./notifications/toast";
import { useAppStore } from "./store/app";
import { addTodo, openTodosView } from "./store/todos";
import { GLOBAL_TERMINALS_KEY } from "./terminals";
import type { Todo } from "./todos";

export const TODO_NOT_SAVED = "Couldn't save the to-do";

/** Where a to-do kept from a tab goes: its project's list, or the Inbox from
 *  the Terminals, which are no project's. */
const todoHome = (projectName: string) => (projectName === GLOBAL_TERMINALS_KEY ? "" : projectName);

/** That list, as a toast or a hint names it. */
export function todoListName(projectName: string): string {
  const home = todoHome(projectName);
  return home ? `${displayNameForProjectName(home, useAppStore.getState().projects)}'s to-dos` : "the Inbox";
}

export const keepAsTodo = (projectName: string, text: string): Promise<Todo> => addTodo(todoHome(projectName), text);

export function todoKeptToast(todo: Todo, title: string): void {
  toast.success(title, { action: { label: "Open", onClick: () => openTodosView(todo.id) } });
}

export const todoNotSaved = (e: unknown) => toast.error(`${TODO_NOT_SAVED}: ${errorText(e)}`);

/** Keeps words of a tab's chat, or a note, as a to-do of its project; false when it
 *  couldn't. */
export async function keepWordsAsTodo(projectName: string, words: string): Promise<boolean> {
  try {
    todoKeptToast(await keepAsTodo(projectName, words), `Saved to ${todoListName(projectName)}`);
    return true;
  } catch (e) {
    todoNotSaved(e);
    return false;
  }
}
