import { RotateCw } from "lucide-react";
import { useTodoChat } from "../../hooks/useTodoChat";
import { openTodoChat } from "../../todoChat";
import { runTodoAgain } from "../../todoRun";
import { todoHasTab, type Todo } from "../../todos";
import { TODO_SMALL } from "./todoStyles";

// What a row offers for a to-do an agent runs or ran: its tab, or another run
// once that tab is gone.
export function TodoRowRan({ todo }: { todo: Todo }) {
  if (useTodoChat(todo) === "open")
    return (
      <button type="button" onClick={() => openTodoChat(todo)} className={TODO_SMALL}>
        Open tab
      </button>
    );
  if (todo.status !== "review" || !todoHasTab(todo)) return null;
  return (
    <button type="button" onClick={() => void runTodoAgain(todo)} className={TODO_SMALL}>
      <RotateCw size={12} aria-hidden />
      Run again
    </button>
  );
}
