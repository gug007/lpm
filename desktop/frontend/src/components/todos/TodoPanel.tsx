import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import { ChevronDown, Loader2, Play, Trash2, X } from "lucide-react";
import { agentName } from "../../agentHandoff";
import type { ComposerValue } from "../../composerValue";
import { toast } from "../../notifications/toast";
import { relativeAgo } from "../../relativeTime";
import { useAppStore } from "../../store/app";
import { removeTodo, updateTodo } from "../../store/todos";
import { editedImages, todoEditable, todoFromEditable } from "../../todoImages";
import {
  errorText,
  lastTodoAgent,
  openTodoTab,
  rememberTodoAgent,
  runTodoIn,
  setTodoStatus,
  type TodoPlace,
} from "../../todoRun";
import { todoHasTab, type Todo } from "../../todos";
import { pickedDay } from "../../todoDay";
import { AI_CLI_OPTIONS } from "../../types";
import { ForwardIcon } from "../icons";
import { InputComposer } from "../InputComposer";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { BTN_PRIMARY, ICON_ACTION, ICON_ACTION_DANGER } from "../ui/buttons";
import { SegmentedControl } from "../ui/SegmentedControl";
import { TodoDayPicker } from "./TodoDayPicker";
import { TodoImageStrip } from "./TodoImageStrip";
import { TodoResultCard } from "./TodoResultCard";
import { TodoTabPicker } from "./TodoTabPicker";
import { TodoWaitingNote } from "./TodoWaitingNote";
import { TODO_CARD, TODO_SMALL } from "./todoStyles";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoPanelProps {
  todo: Todo;
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  onClose: () => void;
}

// "tab": a tab that's already open, picked when it's sent (TodoTabPicker).
type PanelPlace = TodoPlace | "tab";

const PLACES: { value: PanelPlace; label: string }[] = [
  { value: "here", label: "New tab" },
  { value: "copy", label: "Duplicate" },
  { value: "worktree", label: "Worktree" },
  { value: "tab", label: "Open tab" },
];

const failed = (what: string) => (e: unknown) => toast.error(`${what}: ${errorText(e)}`);

// One to-do beside the list: its prompt to read and change in the composer's
// field, images and all, the project it's for, and the one button that hands
// it to an agent.
export function TodoPanel({ todo, projects, projectLabel, onClose }: TodoPanelProps) {
  const seed = useMemo(() => todoEditable(todo.text), [todo.text]);
  const [draft, setDraft] = useState<ComposerValue>(seed);
  const [agent, setAgent] = useState(lastTodoAgent);
  const [place, setPlace] = useState<PanelPlace>("here");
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
    <aside aria-label="To-do" className="flex w-[22rem] shrink-0 flex-col gap-3 overflow-y-auto border-l border-[var(--border)] pl-5 @max-[40rem]/todopage:w-full @max-[40rem]/todopage:border-l-0 @max-[40rem]/todopage:pl-0">
      <div className="app-drag flex items-center gap-1 pt-1.5">
        <span className="text-[12px] text-[var(--text-muted)]">Added {relativeAgo(Math.floor(todo.createdAt / 1000))}</span>
        <span className="flex-1" />
        <button type="button" onClick={() => void removeTodo(todo.id).catch(failed("Couldn't delete the to-do"))} aria-label="Delete to-do" title="Delete" className={ICON_ACTION_DANGER}>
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
                onChange={setAgent}
                label={agentName}
                ariaLabel="Agent"
                triggerClassName="min-w-0 flex-1"
              />
            </div>
          )}
          <button type="button" onClick={run} disabled={!todo.project} className={`${BTN_PRIMARY} flex h-9 items-center justify-center gap-2`}>
            {place === "tab" ? <ForwardIcon size={13} /> : <Play size={12} fill="currentColor" aria-hidden />}
            {!todo.project ? "Pick a project to run it" : place === "tab" ? "Send to an open tab" : `Run in ${projectLabel(todo.project)}`}
          </button>
          <button type="button" onClick={() => setOptions((on) => !on)} aria-expanded={options} className="flex items-center gap-1 self-start text-[12px] text-[var(--text-muted)] hover:text-[var(--text-secondary)]">
            {PLACES.find((p) => p.value === place)?.label} · Options
            <ChevronDown size={12} className={`transition-transform ${options ? "rotate-180" : ""}`} />
          </button>
          {options && <SegmentedControl value={place} options={PLACES} onChange={setPlace} fullWidth ariaLabel="Where it runs" />}
          <TodoWaitingNote todo={todo} />
          {picking && <TodoTabPicker todo={edited()} onClose={() => setPicking(false)} />}
        </div>
      )}

      {todo.status === "running" && (
        <div className={`${TODO_CARD} gap-2`}>
          <p className="flex items-center gap-2 text-[13px] font-medium text-[var(--text-primary)]">
            <Loader2 size={13} className="animate-spin" />
            {agentName(todo.agent)} is working
          </p>
          <p className="text-[12px] text-[var(--text-secondary)]">When its turn ends, this waits for your review.</p>
          {todoHasTab(todo) && (
            <button type="button" onClick={() => openTodoTab(todo)} className={`${TODO_SMALL} self-start`}>
              Open tab
            </button>
          )}
        </div>
      )}

      {todo.status === "review" && <TodoResultCard todo={todo} projectLabel={projectLabel} />}

      {todo.status === "done" && (
        <button type="button" onClick={() => void setTodoStatus(todo, "todo")} className={`${TODO_SMALL} self-start`}>
          Mark not done
        </button>
      )}
    </aside>
  );
}
