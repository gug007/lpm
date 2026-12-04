import type { Todo } from "../../conversation/types";
import { ConversationTodoMark } from "./ConversationTodoMark";

const TEXT = {
  done: "text-[var(--text-muted)] line-through",
  active: "font-semibold text-[var(--text-primary)]",
  pending: "text-[var(--text-primary)]",
} as const;

export function ConversationPlanItems({ todos }: { todos: Todo[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {todos.map((todo, i) => (
        <li key={i} className="flex items-center gap-2 text-[13px] leading-[1.4]">
          <ConversationTodoMark state={todo.state} />
          <span className={`min-w-0 select-text ${TEXT[todo.state]}`}>{todo.text}</span>
        </li>
      ))}
    </ul>
  );
}
