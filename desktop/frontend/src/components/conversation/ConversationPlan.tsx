import { Check, ListChecks } from "lucide-react";
import type { Todo } from "../../conversation/types";
import { FAINT_FILL, SURFACE } from "./conversationScope";

function Mark({ state }: { state: Todo["state"] }) {
  if (state === "done") return <Check size={12} aria-hidden="true" className="shrink-0 text-[var(--accent-green-text)]" />;
  if (state === "active") return <span aria-hidden="true" className="mx-[2.5px] h-[7px] w-[7px] shrink-0 rounded-full bg-[var(--accent-blue)]" />;
  return <span aria-hidden="true" className="mx-px h-2.5 w-2.5 shrink-0 rounded-full border-[1.5px] border-[var(--text-muted)]" />;
}

const TEXT = {
  done: "text-[var(--text-muted)] line-through",
  active: "font-semibold text-[var(--text-primary)]",
  pending: "text-[var(--text-primary)]",
} as const;

// The agent's to-do list as a checklist: what's done, what it's on, what's left.
export function ConversationPlan({ todos }: { todos: Todo[] }) {
  if (todos.length === 0) return null;
  const done = todos.filter((todo) => todo.state === "done").length;
  return (
    <section aria-label="Plan" className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 ${SURFACE}`}>
      <div className="flex items-center gap-2 text-[13px]">
        <ListChecks size={14} aria-hidden="true" className="shrink-0 text-[var(--text-secondary)]" />
        <span className="font-semibold text-[var(--text-primary)]">Plan</span>
        <span className="tabular-nums text-[var(--text-muted)]">
          {done} of {todos.length} done
        </span>
        <span
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={todos.length}
          aria-valuenow={done}
          className={`ml-auto h-[5px] w-[60px] shrink-0 overflow-hidden rounded-full ${FAINT_FILL}`}
        >
          <span className="block h-full rounded-full bg-[var(--accent-green)]" style={{ width: `${(done / todos.length) * 100}%` }} />
        </span>
      </div>
      <ul className="flex flex-col gap-1">
        {todos.map((todo, i) => (
          <li key={i} className="flex items-center gap-2 text-[13px] leading-[1.4]">
            <Mark state={todo.state} />
            <span className={`min-w-0 select-text ${TEXT[todo.state]}`}>{todo.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
