import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowUpToLine, Calendar, Check, Clipboard, Copy, Folder, Pencil, Play, RotateCw, SquareArrowOutUpRight, Trash2, Undo2 } from "lucide-react";
import { shortAgent } from "../../agentHandoff";
import { copyToClipboard } from "../../copyToClipboard";
import { useLastTodoPlace } from "../../hooks/useLastTodoPlace";
import { useTodoChat } from "../../hooks/useTodoChat";
import { toast } from "../../notifications/toast";
import { useOverlay } from "../../store/overlay";
import { moveTodo, updateTodo, type TodoChange } from "../../store/todos";
import { pickedDay } from "../../todoDay";
import { deleteTodo } from "../../todoDelete";
import { openTodoChat } from "../../todoChat";
import { errorText, runTodoAgain, runTodoAsUsual, runTodoIn, setTodoStatus } from "../../todoRun";
import { runHint } from "../../todoRunChoices";
import type { Todo } from "../../todos";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { ContextMenuSeparator } from "../ui/ContextMenuSeparator";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { ContextMenuSubmenu } from "../ui/ContextMenuSubmenu";
import { DAY_CHOICES_WIDTH, TodoDayChoices } from "./TodoDayChoices";
import { TODO_KEYS } from "./todoKeys";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoRowMenuProps {
  todo: Todo;
  x: number;
  y: number;
  // The first of To do in this list; "Move to the top" puts the to-do before it.
  first: Todo | undefined;
  // The agent Run starts.
  agent: string;
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  onOpen: (todo: Todo) => void;
  onClose: () => void;
  // Runs a change that can take the to-do out of its place, keeping the
  // keyboard in the list.
  onChange: (done: Promise<unknown>) => void;
}

const icon = { size: 13, strokeWidth: 1.6 };

// What can be done with a to-do from its row, at the pointer.
export function TodoRowMenu({ todo, x, y, first, agent, projects, projectLabel, onOpen, onClose, onChange }: TodoRowMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const usual = useLastTodoPlace();
  const chat = useTodoChat(todo);
  useOverlay();
  // The arrow keys are the menu's while it's open, not the list's.
  useEffect(() => ref.current?.focus({ preventScroll: true }), []);

  const then = (act: () => void) => () => {
    onClose();
    act();
  };
  const change = (patch: TodoChange, failed: string) => {
    onClose();
    onChange(updateTodo(todo.id, patch).catch((e) => toast.error(`${failed}: ${errorText(e)}`)));
  };
  const waits = todo.status === "todo";
  const done = todo.status === "done";
  // One waiting for its day has no place among the rest until it comes.
  const lifts = waits && !todo.nextOn && first && first.id !== todo.id;
  const move = (before: string) =>
    onChange(moveTodo(todo.id, { before }).catch((e) => toast.error(`Couldn't move the to-do: ${errorText(e)}`)));

  return createPortal(
    <ContextMenuShell x={x} y={y} minWidth={200} onClose={onClose}>
      <div ref={ref} tabIndex={-1} aria-label="To-do" className="outline-none">
        <ContextMenuItem label="Open" icon={<Pencil {...icon} />} shortcut={TODO_KEYS.open} onClick={then(() => onOpen(todo))} />
        {waits && todo.project !== "" && (
          <>
            <ContextMenuItem
              label={`Run with ${shortAgent(agent)}`}
              icon={<Play {...icon} />}
              title={runHint(agent, usual, projectLabel(todo.project))}
              shortcut={TODO_KEYS.run}
              onClick={then(() => void runTodoAsUsual(todo, agent))}
            />
            <ContextMenuItem
              label={usual === "copy" ? "Run in the project" : "Run in a duplicate"}
              icon={usual === "copy" ? <Folder {...icon} /> : <Copy {...icon} />}
              onClick={then(() => void runTodoIn(todo, agent, usual === "copy" ? "here" : "copy"))}
            />
          </>
        )}
        {!waits && chat && (
          <ContextMenuItem
            label={chat === "open" ? "Open tab" : "Open chat"}
            icon={<SquareArrowOutUpRight {...icon} />}
            onClick={then(() => openTodoChat(todo))}
          />
        )}
        {todo.status === "review" && (
          <ContextMenuItem label="Run again" icon={<RotateCw {...icon} />} onClick={then(() => void runTodoAgain(todo))} />
        )}
        <ContextMenuSeparator />
        {lifts && (
          <ContextMenuItem
            label="Move to the top"
            icon={<ArrowUpToLine {...icon} />}
            onClick={then(() => move(first.id))}
          />
        )}
        {waits && (
          <ContextMenuSubmenu label="Next on" icon={<Calendar {...icon} />}>
            <div className="-my-1 flex" style={{ width: DAY_CHOICES_WIDTH }}>
              <TodoDayChoices value={pickedDay(todo)} onPick={(nextOn) => change({ nextOn }, "Couldn't change its day")} />
            </div>
          </ContextMenuSubmenu>
        )}
        <ContextMenuSubmenu label="Project" icon={<Folder {...icon} />}>
          {["", ...projects.map((p) => p.name)].map((name) => (
            <ContextMenuItem
              key={name}
              label={projectLabel(name)}
              checked={name === todo.project}
              trailing={name === todo.project ? <Check size={12} /> : undefined}
              onClick={() => (name === todo.project ? onClose() : change({ project: name }, "Couldn't move the to-do"))}
            />
          ))}
        </ContextMenuSubmenu>
        <ContextMenuSeparator />
        <ContextMenuItem
          label="Copy text"
          icon={<Clipboard {...icon} />}
          onClick={then(() => void copyToClipboard(todo.text).then((ok) => ok && toast.success("Copied the to-do")))}
        />
        <ContextMenuItem
          label={done ? "Mark not done" : "Mark done"}
          icon={done ? <Undo2 {...icon} /> : <Check {...icon} />}
          shortcut={TODO_KEYS.done}
          onClick={then(() => onChange(setTodoStatus(todo, done ? "todo" : "done")))}
        />
        <ContextMenuItem
          label="Delete"
          icon={<Trash2 {...icon} />}
          shortcut={TODO_KEYS.delete}
          destructive
          onClick={then(() => onChange(deleteTodo(todo)))}
        />
      </div>
    </ContextMenuShell>,
    document.body,
  );
}
