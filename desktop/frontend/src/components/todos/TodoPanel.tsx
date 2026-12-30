import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { ChevronDown, ChevronLeft, Play, Trash2, X } from "lucide-react";
import { agentName } from "../../agentHandoff";
import type { ComposerValue } from "../../composerValue";
import { toast } from "../../notifications/toast";
import { relativeAgo } from "../../relativeTime";
import { useAppStore } from "../../store/app";
import { updateTodo } from "../../store/todos";
import { deleteTodo } from "../../todoDelete";
import { editedImages, todoEditable, todoFromEditable } from "../../todoImages";
import { errorText, runTodoIn, setTodoStatus } from "../../todoRun";
import {
  lastTodoAgent,
  lastTodoTarget,
  rememberTodoAgent,
  rememberTodoPick,
  rememberTodoTarget,
  runWords,
  todoPick,
  type TodoTarget,
} from "../../todoRunChoices";
import type { Todo } from "../../todos";
import { pickedDay } from "../../todoDay";
import { AI_CLI_OPTIONS } from "../../types";
import { ForwardIcon } from "../icons";
import { InputComposer } from "../InputComposer";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { BTN_PRIMARY, ICON_ACTION, ICON_ACTION_DANGER } from "../ui/buttons";
import { SegmentedControl } from "../ui/SegmentedControl";
import { TodoDayPicker } from "./TodoDayPicker";
import { TodoDoneCard } from "./TodoDoneCard";
import { TodoImageStrip } from "./TodoImageStrip";
import { TodoModelMenu } from "./TodoModelMenu";
import { TodoResultCard } from "./TodoResultCard";
import { TodoRunningCard } from "./TodoRunningCard";
import { TodoTabPicker } from "./TodoTabPicker";
import { TodoWaitingNote } from "./TodoWaitingNote";
import { TODO_SMALL } from "./todoStyles";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoPanelProps {
  todo: Todo;
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  onClose: () => void;
  // Beside the list in a project's To-dos tab rather than on the To-dos page: it
  // brings its own padding, and its top doesn't move the window.
  inTab?: boolean;
  // False while its tab is hidden.
  visible?: boolean;
}

const PLACES: { value: TodoTarget; label: string }[] = [
  { value: "here", label: "New tab" },
  { value: "copy", label: "Duplicate" },
  { value: "worktree", label: "Worktree" },
  { value: "tab", label: "Open tab" },
];

const failed = (what: string) => (e: unknown) => toast.error(`${what}: ${errorText(e)}`);

// One to-do beside the list: its prompt to read and change in the composer's
// field, images and all, the project it's for, and the one button that hands
// it to an agent.
export function TodoPanel({ todo, projects, projectLabel, onClose, inTab = false, visible = true }: TodoPanelProps) {
  const seed = useMemo(() => todoEditable(todo.text), [todo.text]);
  const [draft, setDraft] = useState<ComposerValue>(seed);
  const [pick, setPick] = useState(() => todoPick(lastTodoAgent()));
  const { agent } = pick;
  const [place, setPlace] = useState(lastTodoTarget);
  const [options, setOptions] = useState(false);
  const [picking, setPicking] = useState(false);
  const sent = useRef(todo.text);
  const saveWhenReady = useRef(false);
  const root = useAppStore((s) => s.projects.find((p) => p.name === todo.project)?.root);
  useEffect(() => {
    setDraft(seed);
    sent.current = todo.text;
  }, [seed, todo.text]);

  // An image still being saved is waited for: the to-do saves once it's there.
  const saveText = (value = draft) => {
    if (value.pending) {
      saveWhenReady.current = true;
      return;
    }
    saveWhenReady.current = false;
    const text = todoFromEditable(value);
    if (!text || text === sent.current) return;
    sent.current = text;
    void updateTodo(todo.id, { text }).catch(failed("Couldn't save the to-do"));
  };
  const change = (value: ComposerValue) => {
    setDraft(value);
    if (saveWhenReady.current && !value.pending) saveText(value);
  };
  const leave = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) saveText();
  };
  const edited = () => ({ ...todo, text: todoFromEditable(draft) || todo.text });
  const choosePlace = (next: TodoTarget) => {
    setPlace(next);
    rememberTodoTarget(next);
  };
  const run = () => {
    saveText();
    if (place === "tab") {
      setPicking(true);
      return;
    }
    rememberTodoAgent(agent);
    void runTodoIn(edited(), agent, place);
  };

  return (
    <aside
      aria-label="To-do"
      className={`flex w-[22rem] shrink-0 flex-col gap-3 overflow-y-auto border-l border-[var(--border)] @max-[40rem]/todopage:w-full @max-[40rem]/todopage:border-l-0 ${
        inTab ? "px-4 py-1.5" : "pl-5 @max-[40rem]/todopage:pl-0"
      }`}
    >
      <div className={`flex items-center gap-1 pt-1.5 ${inTab ? "" : "app-drag"}`}>
        <button type="button" onClick={onClose} aria-label="Back to the list" title="Back to the list" className={`${ICON_ACTION} hidden @max-[40rem]/todopage:flex`}>
          <ChevronLeft size={15} />
        </button>
        <span className="text-[12px] text-[var(--text-muted)]">Added {relativeAgo(Math.floor(todo.createdAt / 1000))}</span>
        <span className="flex-1" />
        <button type="button" onClick={() => void deleteTodo(edited())} aria-label="Delete to-do" title="Delete" className={ICON_ACTION_DANGER}>
          <Trash2 size={14} />
        </button>
        <button type="button" onClick={onClose} aria-label="Close" className={ICON_ACTION}>
          <X size={14} />
        </button>
      </div>

      <div onBlur={leave} aria-label="Prompt" role="group">
        <InputComposer
          key={`${todo.id}:${todo.text}`}
          tone="terminal"
          defaultValue={seed}
          onChange={change}
          onSubmit={() => {
            saveText();
            (document.activeElement as HTMLElement | null)?.blur();
          }}
          placeholder="What the agent should do"
          aiCwd={root}
          titled
        />
      </div>
      <p className="-mt-1.5 text-[11.5px] text-[var(--text-muted)]">
        The first line is the title. All of it, images too, is what the agent gets. Return saves.
      </p>
      <TodoImageStrip paths={editedImages(draft)} />

      <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
        <span className="w-14 shrink-0">Project</span>
        <AnchoredSelect
          value={todo.project}
          options={["", ...projects.map((p) => p.name)]}
          onChange={(project) => void updateTodo(todo.id, { project }).catch(failed("Couldn't move the to-do"))}
          label={projectLabel}
          ariaLabel="Project"
          triggerClassName="min-w-0 flex-1"
        />
      </div>

      {todo.status === "todo" && (
        <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
          <span className="w-14 shrink-0">Next on</span>
          <TodoDayPicker
            value={pickedDay(todo)}
            onChange={(nextOn) => void updateTodo(todo.id, { nextOn }).catch(failed("Couldn't change its day"))}
            triggerClassName="min-w-0 flex-1"
          />
        </div>
      )}

      {todo.status === "todo" && (
        <div className="mt-1 flex flex-col gap-2.5 rounded-lg border border-[var(--border)] p-3">
          {place !== "tab" && (
            <div className="flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
              <span className="w-14 shrink-0">Run with</span>
              <AnchoredSelect
                value={agent}
                options={AI_CLI_OPTIONS.map((o) => o.value)}
                onChange={(next) => setPick(todoPick(next))}
                label={agentName}
                ariaLabel="Agent"
                triggerClassName="min-w-0 flex-1"
              />
            </div>
          )}
          {place !== "tab" && (
            <TodoModelMenu
              pick={pick}
              onChange={(next) => {
                setPick(next);
                rememberTodoPick(next);
              }}
              projectName={todo.project}
            />
          )}
          <button type="button" onClick={run} disabled={!todo.project} className={`${BTN_PRIMARY} flex h-9 items-center justify-center gap-2`}>
            {place === "tab" ? <ForwardIcon size={13} /> : <Play size={12} fill="currentColor" aria-hidden />}
            {!todo.project ? "Pick a project to run it" : place === "tab" ? "Send to an open tab" : runWords(place, projectLabel(todo.project))}
          </button>
          <button type="button" onClick={() => setOptions((on) => !on)} aria-expanded={options} className="flex items-center gap-1 self-start text-[12px] text-[var(--text-muted)] hover:text-[var(--text-secondary)]">
            {PLACES.find((p) => p.value === place)?.label} · Options
            <ChevronDown size={12} className={`transition-transform ${options ? "rotate-180" : ""}`} />
          </button>
          {options && <SegmentedControl value={place} options={PLACES} onChange={choosePlace} fullWidth ariaLabel="Where it runs" />}
          <TodoWaitingNote todo={todo} />
          {picking && <TodoTabPicker todo={edited()} onClose={() => setPicking(false)} />}
        </div>
      )}

      {todo.status === "running" && <TodoRunningCard todo={todo} />}

      {todo.status === "review" && <TodoResultCard todo={todo} projectLabel={projectLabel} visible={visible} />}

      {todo.status === "done" && todo.beganAt > 0 && <TodoDoneCard todo={todo} />}
      {todo.status === "done" && !todo.beganAt && (
        <button type="button" onClick={() => void setTodoStatus(todo, "todo")} className={`${TODO_SMALL} self-start`}>
          Mark not done
        </button>
      )}
    </aside>
  );
}
