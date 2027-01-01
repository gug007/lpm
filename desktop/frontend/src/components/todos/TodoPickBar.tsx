import { useState } from "react";
import { Calendar, ChevronDown, Folder, Play, Trash2 } from "lucide-react";
import { agentName, shortAgent } from "../../agentHandoff";
import { fileUnder, waitForDay } from "../../todoBatch";
import { pickedDay } from "../../todoDay";
import { deleteTodos } from "../../todoDelete";
import { runTodosApart, setTodoStatus } from "../../todoRun";
import { rememberTodoAgent } from "../../todoRunChoices";
import type { Todo } from "../../todos";
import type { AICLI } from "../../types";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { MENU_PANEL_CLASS } from "../ui/ContextMenuShell";
import { TodoAgentMenu } from "./TodoAgentMenu";
import { TodoBarMenu } from "./TodoBarMenu";
import { DAY_CHOICES_WIDTH, TodoDayChoices } from "./TodoDayChoices";
import { TodoProjectItems } from "./TodoProjectItems";
import { TODO_RUN, TODO_SMALL } from "./todoStyles";
import type { TodoProjectOption } from "./useTodoProjects";

interface TodoPickBarProps {
  picked: Todo[];
  agent: string;
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  onClear: () => void;
}

function where(picked: Todo[], projectLabel: (name: string) => string): string {
  const names = [...new Set(picked.filter((t) => t.project).map((t) => projectLabel(t.project)))];
  if (names.length === 0) return "";
  if (names.length <= 2) return `in ${names.join(" and ")}`;
  return `in ${names.length} projects`;
}

// What they all have in common, or null.
function shared(values: string[]): string | null {
  return values.length > 0 && values.every((v) => v === values[0]) ? values[0] : null;
}

// What can be done to the to-dos picked together: run each with the agent in
// a duplicate of its own project, so they work side by side, or put them off,
// file, tick or delete them all.
export function TodoPickBar({ picked, agent, projects, projectLabel, onClear }: TodoPickBarProps) {
  const [open, setOpen] = useState(false);
  const runnable = picked.filter((t) => t.status === "todo" && t.project);
  const waiting = picked.filter((t) => t.status === "todo");
  const open_ = picked.filter((t) => t.status !== "done");
  const left = picked.length - runnable.length;

  const run = () => {
    onClear();
    void runTodosApart(runnable, agent);
  };
  const tick = () => {
    onClear();
    open_.forEach((t) => void setTodoStatus(t, "done"));
  };

  return (
    <div
      role="toolbar"
      aria-label="Picked to-dos"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-[color-mix(in_srgb,var(--accent-blue)_40%,transparent)] bg-[color-mix(in_srgb,var(--accent-blue)_10%,var(--bg-secondary))] px-3 py-2"
    >
      <span className="shrink-0 text-[13px] font-semibold text-[var(--text-primary)]">{picked.length} selected</span>
      <span className="min-w-0 truncate text-[12px] text-[var(--text-secondary)]">{where(picked, projectLabel)}</span>
      <span className="flex-1" />
      <TodoAgentMenu
        open={open}
        onClose={() => setOpen(false)}
        current={agent}
        onPick={(next) => {
          setOpen(false);
          rememberTodoAgent(next);
        }}
        anchor={(ref) => (
          <div ref={ref} className="inline-flex">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={open}
              title={`Runs with ${agentName(agent)}`}
              className={TODO_SMALL}
            >
              <AgentGlyph agent={agent as AICLI} size={12} />
              {shortAgent(agent)}
              <ChevronDown size={12} aria-hidden />
            </button>
          </div>
        )}
      />
      <button
        type="button"
        onClick={run}
        disabled={runnable.length === 0}
        title={left > 0 ? `${left} of them can't run: no project yet, or already running` : undefined}
        className={TODO_RUN}
      >
        <Play size={11} fill="currentColor" aria-hidden />
        {runnable.length === 1 ? "Run in a duplicate" : `Run ${runnable.length} in duplicates`}
      </button>
      <TodoBarMenu
        label="Next on"
        icon={<Calendar size={12} aria-hidden />}
        role="dialog"
        width={DAY_CHOICES_WIDTH}
        disabled={waiting.length === 0}
        panelClassName="flex rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl"
      >
        <TodoDayChoices
          value={shared(waiting.map((t) => pickedDay(t)))}
          onPick={(day) => {
            onClear();
            void waitForDay(waiting, day);
          }}
        />
      </TodoBarMenu>
      <TodoBarMenu label="Project" icon={<Folder size={12} aria-hidden />} width={200} panelClassName={MENU_PANEL_CLASS}>
        <TodoProjectItems
          projects={projects}
          projectLabel={projectLabel}
          current={shared(picked.map((t) => t.project))}
          onPick={(name) => {
            onClear();
            void fileUnder(picked, name, projectLabel(name));
          }}
        />
      </TodoBarMenu>
      <button type="button" onClick={tick} disabled={open_.length === 0} className={TODO_SMALL}>
        Mark done
      </button>
      <button
        type="button"
        onClick={() => {
          onClear();
          void deleteTodos(picked);
        }}
        aria-label="Delete"
        title="Delete"
        className={`${TODO_SMALL} !px-[7px]`}
      >
        <Trash2 size={13} aria-hidden />
      </button>
      <button type="button" onClick={onClear} className={TODO_SMALL}>
        Clear
      </button>
    </div>
  );
}
