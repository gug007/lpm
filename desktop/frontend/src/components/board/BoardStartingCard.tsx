import { Loader2 } from "lucide-react";
import { agentName } from "../../agentHandoff";
import type { TaskStart } from "../../boardUpNext";
import { todoTitle, type Todo } from "../../todos";

const MAKING = { worktree: "worktree", copy: "duplicate" };

interface BoardStartingCardProps {
  todo: Todo;
  start: TaskStart;
  projectLabel: string;
}

/** A task just run from the board, until its agent has a card of its own. */
export function BoardStartingCard({ todo, start: { agent, place }, projectLabel }: BoardStartingCardProps) {
  // Its copy is ready once the to-do says it's running.
  const making = place !== "here" && todo.status === "todo";
  return (
    <div
      role="status"
      className="flex min-w-0 flex-col gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-2.5"
    >
      <div className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-[var(--text-primary)]">
        <span className="min-w-0 flex-1 truncate">{todoTitle(todo.text)}</span>
        <Loader2 size={12} className="shrink-0 animate-spin text-[var(--text-muted)]" aria-hidden />
      </div>
      <p className="text-[12px] leading-snug text-[var(--text-muted)]">
        {making ? `Making a ${MAKING[place]} of ${projectLabel}…` : `Starting ${agentName(agent)}…`}
      </p>
    </div>
  );
}
