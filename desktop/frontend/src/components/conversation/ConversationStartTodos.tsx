import { useMemo } from "react";
import { useTodos } from "../../store/todoList";
import { runTodoInTab } from "../../todoRun";
import { placedTodos, todoTitle, UP_NEXT } from "../../todos";
import { FAINT_FILL } from "./conversationScope";
import { START_CAPTION } from "./conversationStartStyle";

// The project's next to-dos, to start a new chat with: a click sends one to
// this tab's agent and marks it running here.
export function ConversationStartTodos({
  projectName,
  terminalId,
  agent,
  send,
}: {
  projectName: string;
  terminalId: string;
  agent: string;
  send: (text: string) => boolean;
}) {
  const items = useTodos((s) => s.items);
  const todos = useMemo(
    () => placedTodos(items, { kind: "project", name: projectName }).slice(0, UP_NEXT),
    [items, projectName],
  );
  if (todos.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className={START_CAPTION}>Start from a to-do</h3>
      <div className="flex flex-wrap gap-1.5">
        {todos.map((todo) => (
          <button
            key={todo.id}
            type="button"
            title={todo.text}
            onClick={() => void runTodoInTab(todo, projectName, terminalId, agent, send)}
            className={`max-w-full truncate rounded-full px-3 py-1 text-[12.5px] text-[var(--text-secondary)] transition-colors ${FAINT_FILL} hover:text-[var(--text-primary)]`}
          >
            {todoTitle(todo.text)}
          </button>
        ))}
      </div>
    </section>
  );
}
