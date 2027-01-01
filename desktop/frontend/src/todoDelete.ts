import { toast } from "./notifications/toast";
import { plural } from "./projectArchive";
import { putTodosBack, removeTodo, useTodos } from "./store/todos";
import { errorText } from "./todoRun";
import { ALL_TODOS, placedTodos, todoTitle, type Todo } from "./todos";

/** Deletes to-dos, with one Undo putting them all back as they were, in place. */
export async function deleteTodos(todos: Todo[]): Promise<void> {
  const order = placedTodos(useTodos.getState().items, ALL_TODOS).map((t) => t.id);
  const results = await Promise.allSettled(todos.map((t) => removeTodo(t.id)));
  const deleted = todos.filter((_, i) => results[i].status === "fulfilled");
  const failed = results.find((r) => r.status === "rejected");
  if (failed) {
    const kept = todos.length - deleted.length;
    toast.error(`Couldn't delete ${todos.length === 1 ? "the to-do" : plural(kept, "to-do")}: ${errorText(failed.reason)}`);
  }
  if (deleted.length === 0) return;
  const what = deleted.length === 1 ? `“${todoTitle(deleted[0].text)}”` : plural(deleted.length, "to-do");
  const undo = () =>
    putTodosBack(deleted, order).catch((e) =>
      toast.error(`Couldn't put ${deleted.length === 1 ? "it" : "them"} back: ${errorText(e)}`),
    );
  toast(`Deleted ${what}`, { action: { label: "Undo", onClick: () => void undo() } });
}

export const deleteTodo = (todo: Todo): Promise<void> => deleteTodos([todo]);
