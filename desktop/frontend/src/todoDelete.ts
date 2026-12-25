import { toast } from "./notifications/toast";
import { addTodo, moveTodo, removeTodo, updateTodo, useTodos } from "./store/todos";
import { errorText } from "./todoRun";
import { ALL_TODOS, placedTodos, todoTitle, type Todo } from "./todos";

/** Deletes a to-do, with Undo putting it back as it was, in its place. */
export async function deleteTodo(todo: Todo): Promise<void> {
  const placed = placedTodos(useTodos.getState().items, ALL_TODOS);
  const at = placed.findIndex((t) => t.id === todo.id);
  const next = at >= 0 ? placed[at + 1] : undefined;
  const prev = at > 0 ? placed[at - 1] : undefined;
  try {
    await removeTodo(todo.id);
  } catch (e) {
    toast.error(`Couldn't delete the to-do: ${errorText(e)}`);
    return;
  }
  const restore = async () => {
    const back = await addTodo(todo.project, todo.text, todo.nextOn);
    if (todo.status !== "todo") {
      await updateTodo(back.id, { status: todo.status, agent: todo.agent, tab: todo.tab });
      return;
    }
    const anchor = next ? { before: next.id } : prev ? { after: prev.id } : null;
    if (anchor) await moveTodo(back.id, anchor).catch(() => undefined);
  };
  toast(`Deleted “${todoTitle(todo.text)}”`, {
    action: { label: "Undo", onClick: () => void restore().catch((e) => toast.error(`Couldn't put it back: ${errorText(e)}`)) },
  });
}
