import { useEffect } from "react";
import { ListChecks, X } from "lucide-react";
import { useTodos } from "../store/todoList";
import { todoWaitsHere } from "../todoTab";
import { todoTitle } from "../todos";

interface ComposerTodoStripProps {
  // The to-do the prompt on screen was put here for, if any.
  todoId: string | null;
  projectName: string;
  terminalId: string;
  onDetach: () => void;
}

// Under a prompt that is a to-do waiting to be sent: which to-do, so it's
// known that sending runs it, and a way to send the words alone.
export function ComposerTodoStrip({ todoId, projectName, terminalId, onDetach }: ComposerTodoStripProps) {
  const todo = useTodos((s) => (todoId ? s.items.find((t) => t.id === todoId) : undefined));
  const waits = todo?.status === "todo";
  const at = todo?.tab;
  useEffect(() => {
    if (todoId && waits) todoWaitsHere(todoId, projectName, terminalId);
  }, [todoId, waits, at, projectName, terminalId]);

  if (!todo || !waits) return null;
  return (
    <div className="flex items-center gap-1.5 px-3.5 pb-0.5 pt-0.5 text-[11px] text-[var(--composer-fg-muted)]">
      <ListChecks size={12} aria-hidden className="shrink-0 text-[var(--accent-violet)]" />
      <span className="min-w-0 truncate" title={todo.text}>
        To-do: {todoTitle(todo.text)}
      </span>
      <span className="shrink-0">· Send to run it</span>
      <button
        type="button"
        onClick={onDetach}
        aria-label="Send without running the to-do"
        title="Send without running the to-do"
        className="shrink-0 rounded p-0.5 transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--composer-fg)]"
      >
        <X size={11} aria-hidden />
      </button>
    </div>
  );
}
