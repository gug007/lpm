import { Play } from "lucide-react";
import { agentName } from "../../agentHandoff";
import { relativeTime } from "../../relativeTime";
import { openTodoTab, runTodo, setTodoStatus } from "../../todoRun";
import { todoHasTab, todoTitle, type Todo } from "../../todos";
import { TodoMark } from "./TodoMark";
import { TODO_INBOX_TAG, TODO_RUN, TODO_SMALL, TODO_TAG } from "./todoStyles";

interface TodoRowProps {
  todo: Todo;
  // The project's name for its tag; null leaves the tag out (a project's own list).
  projectLabel: string | null;
  selected: boolean;
  // The agent Run starts.
  agent: string;
  onSelect: (todo: Todo) => void;
}

// "Claude", not "Claude Code", so the row's time column has room.
const shortAgent = (id: string) => agentName(id).split(" ")[0];
const ago = (ms: number) => relativeTime(Math.floor(ms / 1000));

function meta(todo: Todo): { text: string; tone: string } {
  if (todo.status === "review") return { text: `${shortAgent(todo.agent)} finished`, tone: "text-[var(--accent-blue)]" };
  if (todo.status === "running") return { text: `${shortAgent(todo.agent)} · ${ago(todo.runAt)}`, tone: "text-[var(--text-secondary)]" };
  if (todo.status === "done") return { text: ago(todo.doneAt), tone: "text-[var(--text-muted)]" };
  return { text: ago(todo.createdAt), tone: "text-[var(--text-muted)]" };
}

// One to-do, the same wherever it's listed: its box, its title, its project,
// how it stands, and what can be done with it from here.
export function TodoRow({ todo, projectLabel, selected, agent, onSelect }: TodoRowProps) {
  const { text, tone } = meta(todo);
  const done = todo.status === "done";
  return (
    <div
      className={`group flex h-10 items-center gap-2.5 rounded-md px-2.5 transition-colors ${
        selected ? "bg-[var(--bg-active)]" : "hover:bg-[var(--bg-hover)]"
      }`}
    >
      <TodoMark todo={todo} onToggle={() => void setTodoStatus(todo, done ? "todo" : "done")} />
      <button
        type="button"
        onClick={() => onSelect(todo)}
        className={`min-w-0 flex-1 truncate text-left text-[13px] ${
          done ? "text-[var(--text-muted)] line-through" : "text-[var(--text-primary)]"
        }`}
      >
        {todoTitle(todo.text)}
      </button>
      {projectLabel !== null && (
        <span className={todo.project ? TODO_TAG : TODO_INBOX_TAG} title={projectLabel}>
          {projectLabel}
        </span>
      )}
      <span className={`w-28 shrink-0 truncate text-right text-[12px] ${tone}`}>{text}</span>
      <span className="flex w-[4.5rem] shrink-0 justify-end">
        {todo.status === "todo" && todo.project !== "" && (
          <button
            type="button"
            onClick={() => void runTodo(todo, agent)}
            title={`Run with ${agentName(agent)}`}
            className={`${TODO_RUN} ${selected ? "" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"}`}
          >
            <Play size={11} fill="currentColor" aria-hidden />
            Run
          </button>
        )}
        {(todo.status === "running" || todo.status === "review") && todoHasTab(todo) && (
          <button type="button" onClick={() => openTodoTab(todo)} className={TODO_SMALL}>
            Open tab
          </button>
        )}
      </span>
    </div>
  );
}
