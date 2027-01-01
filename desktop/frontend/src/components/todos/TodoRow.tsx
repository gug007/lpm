import type { MouseEvent, PointerEvent } from "react";
import { GripVertical, Pencil } from "lucide-react";
import { shortAgent } from "../../agentHandoff";
import { relativeTime } from "../../relativeTime";
import { setTodoStatus } from "../../todoRun";
import { isoDate } from "../../jobsScheduleRules";
import { longDayLabel, todoDay } from "../../todoDay";
import { waitingTab, type Todo } from "../../todos";
import { TodoDayMark } from "./TodoDayMark";
import { TodoMark } from "./TodoMark";
import { TodoRowProject } from "./TodoRowProject";
import { TodoRowRan } from "./TodoRowRan";
import { TodoRunButton } from "./TodoRunButton";
import { TodoTitle } from "./TodoTitle";
import { todoEnded, TODO_INBOX_TAG, TODO_TAG } from "./todoStyles";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoRowProps {
  todo: Todo;
  // Whether its project shows as a tag (left out in a project's own list).
  showProject: boolean;
  // The projects it can be for, and how one is named.
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  selected: boolean;
  // Picked together with others, for one action on all of them.
  picked: boolean;
  // Its agent stopped to ask something.
  asks: boolean;
  // The agent Run starts.
  agent: string;
  onClick: (todo: Todo, e: MouseEvent) => void;
  onMenu: (todo: Todo, e: MouseEvent<HTMLElement>) => void;
  // Its right-click menu is open.
  menuOpen: boolean;
  // Set for a waiting to-do the list lets you drag to a new place.
  onGrab?: (todo: Todo, e: PointerEvent<HTMLElement>) => void;
  dragging: boolean;
  // Where a dragged to-do would land, drawn as a line on this row's edge.
  line: "above" | "below" | null;
}

const DAY = 24 * 60 * 60 * 1000;

const ago = (ms: number) => relativeTime(Math.floor(ms / 1000));

// Past a week, the days themselves: "1w" hides which of two weeks it was.
function doneAgo(at: number): string {
  const days = Math.floor((Date.now() - at) / DAY);
  return days < 7 ? ago(at) : `${days}d`;
}

function meta(todo: Todo, asks: boolean): { text: string; tone: string; title?: string } {
  if (asks) return { text: `${shortAgent(todo.agent)} needs you`, tone: "font-medium text-[var(--accent-amber-text)]" };
  if (todo.status === "review") {
    const { said, tone } = todoEnded(todo);
    return { text: `${shortAgent(todo.agent)} ${said}`, tone };
  }
  if (todo.status === "running") return { text: `${shortAgent(todo.agent)} · ${ago(todo.runAt)}`, tone: "text-[var(--text-secondary)]" };
  if (todo.status === "done") {
    const title = `Finished on ${longDayLabel(isoDate(new Date(todo.doneAt)))}`;
    return { text: doneAgo(todo.doneAt), tone: "text-[var(--text-muted)]", title };
  }
  if (waitingTab(todo)) return { text: "Waiting in a tab", tone: "text-[var(--text-secondary)]" };
  return { text: ago(todo.createdAt), tone: "text-[var(--text-muted)]" };
}

const LINE = "pointer-events-none absolute inset-x-2 h-0.5 rounded-full bg-[var(--accent-blue)]";

// Its project, standing and actions: in the row's own line while the list has
// room, under the title when it doesn't, lined up with it (grip, box, gaps).
const TAIL =
  "contents @max-[45rem]/todos:flex @max-[45rem]/todos:min-w-0 @max-[45rem]/todos:basis-full @max-[45rem]/todos:items-center @max-[45rem]/todos:gap-2.5 @max-[45rem]/todos:pl-[3.125rem]";

// One to-do, the same wherever it's listed: its box, its title, its project,
// how it stands, and what can be done with it from here.
export function TodoRow({ todo, showProject, projects, projectLabel, selected, picked, asks, agent, onClick, onMenu, menuOpen, onGrab, dragging, line }: TodoRowProps) {
  const { text, tone, title } = meta(todo, asks);
  const day = todoDay(todo);
  const done = todo.status === "done";
  const tint = picked
    ? "bg-[color-mix(in_srgb,var(--accent-blue)_14%,transparent)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent-blue)_45%,transparent)]"
    : selected
      ? "bg-[var(--bg-active)]"
      : menuOpen
        ? "bg-[var(--bg-hover)]"
        : "hover:bg-[var(--bg-hover)] focus-within:bg-[var(--bg-hover)]";
  return (
    <div
      data-todo-id={todo.id}
      onContextMenu={(e) => onMenu(todo, e)}
      className={`group relative flex h-10 items-center gap-2.5 rounded-md pl-1 pr-2.5 transition-colors @max-[45rem]/todos:h-auto @max-[45rem]/todos:flex-wrap @max-[45rem]/todos:gap-y-1 @max-[45rem]/todos:py-2 ${tint} ${dragging ? "opacity-40" : ""}`}
    >
      {line && <span className={`${LINE} ${line === "above" ? "-top-px" : "-bottom-px"}`} aria-hidden />}
      {onGrab ? (
        <span
          onPointerDown={(e) => onGrab(todo, e)}
          title="Drag to change the order"
          aria-hidden
          className="flex h-6 w-3.5 shrink-0 cursor-grab items-center justify-center text-[var(--text-muted)] opacity-0 transition-opacity active:cursor-grabbing group-hover:opacity-100"
        >
          <GripVertical size={12} />
        </span>
      ) : (
        <span className="w-3.5 shrink-0" aria-hidden />
      )}
      <TodoMark todo={todo} asks={asks} onToggle={() => void setTodoStatus(todo, done ? "todo" : "done")} />
      <button
        type="button"
        data-todo-focus
        onClick={(e) => onClick(todo, e)}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[13px] outline-none"
      >
        <span
          className={`min-w-0 truncate @max-[45rem]/todos:line-clamp-2 @max-[45rem]/todos:whitespace-normal ${
            done ? "text-[var(--text-muted)] line-through" : "text-[var(--text-primary)]"
          }`}
        >
          <TodoTitle text={todo.text} />
        </span>
        <Pencil
          size={12}
          aria-hidden
          className="shrink-0 text-[var(--text-muted)] opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
        />
      </button>
      <span className={TAIL}>
        {showProject && (
          <span className={todo.project ? TODO_TAG : TODO_INBOX_TAG} title={projectLabel(todo.project)}>
            {projectLabel(todo.project)}
          </span>
        )}
        <span title={title} className={`w-28 shrink-0 truncate text-right text-[12px] @max-[45rem]/todos:w-auto @max-[45rem]/todos:text-left ${tone}`}>
          {day ? <TodoDayMark {...day} /> : text}
        </span>
        <span className="flex w-40 shrink-0 justify-end @max-[45rem]/todos:ml-auto @max-[45rem]/todos:w-auto">
          {todo.status === "todo" &&
            (todo.project ? (
              <TodoRunButton todo={todo} agent={agent} projectLabel={projectLabel(todo.project)} shown={selected} />
            ) : (
              <TodoRowProject todo={todo} projects={projects} projectLabel={projectLabel} shown={selected} />
            ))}
          {(todo.status === "running" || todo.status === "review") && <TodoRowRan todo={todo} />}
        </span>
      </span>
    </div>
  );
}
