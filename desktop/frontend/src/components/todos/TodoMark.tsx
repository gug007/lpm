import { Check, Loader2 } from "lucide-react";
import type { Todo } from "../../todos";
import { BellIcon } from "../icons";
import { todoEnded } from "./todoStyles";

// The box at a to-do's start: ticks it done (or back), and says at a glance
// whether its agent is running, waits for your answer or waits for your review.
export function TodoMark({ todo, asks = false, onToggle }: { todo: Todo; asks?: boolean; onToggle: () => void }) {
  if (asks) {
    return (
      <span
        className="flex h-4 w-4 shrink-0 items-center justify-center text-[var(--accent-amber)]"
        role="img"
        aria-label="Needs you"
      >
        <BellIcon />
      </span>
    );
  }
  if (todo.status === "running") {
    return (
      <span className="flex h-4 w-4 shrink-0 items-center justify-center" role="img" aria-label="Running">
        <Loader2 size={15} className="animate-spin text-[var(--text-muted)]" />
      </span>
    );
  }
  const done = todo.status === "done";
  const ended = todo.status === "review" ? todoEnded(todo) : null;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={done ? "Mark not done" : "Mark done"}
      title={done ? "Mark not done" : "Mark done"}
      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] transition-colors ${
        done
          ? "border-[var(--text-muted)] bg-[var(--text-muted)] text-[var(--bg-primary)]"
          : ended
            ? ended.edge
            : "border-[var(--text-muted)] hover:border-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
      }`}
    >
      {done && <Check size={11} strokeWidth={3} />}
      {ended && <span className={`h-1.5 w-1.5 rounded-[1px] ${ended.fill}`} />}
    </button>
  );
}
