import { useState } from "react";
import { ChevronDown, Play } from "lucide-react";
import { agentName, shortAgent } from "../../agentHandoff";
import { runTodosApart, setTodoStatus } from "../../todoRun";
import { rememberTodoAgent } from "../../todoRunChoices";
import type { Todo } from "../../todos";
import type { AICLI } from "../../types";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { TodoAgentMenu } from "./TodoAgentMenu";
import { TODO_RUN, TODO_SMALL } from "./todoStyles";

interface TodoPickBarProps {
  picked: Todo[];
  agent: string;
  projectLabel: (name: string) => string;
  onClear: () => void;
}

function where(picked: Todo[], projectLabel: (name: string) => string): string {
  const names = [...new Set(picked.filter((t) => t.project).map((t) => projectLabel(t.project)))];
  if (names.length === 0) return "";
  if (names.length <= 2) return `in ${names.join(" and ")}`;
  return `in ${names.length} projects`;
}

// What can be done to the to-dos picked together: run each with the agent in
// a duplicate of its own project, so they work side by side, or tick them all.
export function TodoPickBar({ picked, agent, projectLabel, onClear }: TodoPickBarProps) {
  const [open, setOpen] = useState(false);
  const runnable = picked.filter((t) => t.status === "todo" && t.project);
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
      <span className="text-[13px] font-semibold text-[var(--text-primary)]">{picked.length} selected</span>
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
        {runnable.length === 1 ? "Run it in a duplicate" : `Run ${runnable.length}, each in its own duplicate`}
      </button>
      <button type="button" onClick={tick} disabled={open_.length === 0} className={TODO_SMALL}>
        Mark done
      </button>
      <button type="button" onClick={onClear} className={TODO_SMALL}>
        Clear
      </button>
    </div>
  );
}
