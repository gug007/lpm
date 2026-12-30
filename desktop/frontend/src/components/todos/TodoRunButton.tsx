import { useState } from "react";
import { ChevronDown, Copy, Folder, FolderGit2, Play } from "lucide-react";
import { shortAgent } from "../../agentHandoff";
import { useLastTodoPlace } from "../../hooks/useLastTodoPlace";
import { runTodoAsUsual, runTodoIn } from "../../todoRun";
import { rememberTodoAgent, runHint, type TodoPlace } from "../../todoRunChoices";
import type { Todo } from "../../todos";
import { ForwardIcon } from "../icons";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { TodoAgentMenu } from "./TodoAgentMenu";
import { TodoTabPicker } from "./TodoTabPicker";
import { TODO_RUN_CARET, TODO_RUN_FACE } from "./todoStyles";

interface TodoRunButtonProps {
  todo: Todo;
  // The agent Run starts: the one picked last.
  agent: string;
  // Its project's name, for where it runs.
  projectLabel: string;
  // Shown at all times rather than on the row's hover.
  shown: boolean;
}

const PLACES = [
  { place: "here", label: "Run in the project", description: "A new tab in its own folder", icon: Folder },
  { place: "copy", label: "Run in a duplicate", description: "A copy of the project made for it", icon: Copy },
  { place: "worktree", label: "Run in a worktree", description: "A new branch in a Git worktree", icon: FolderGit2 },
] as const;

// Run, naming the agent it starts and hinting at where, with a menu beside it to
// run with another agent, somewhere else, or in a tab that's open.
export function TodoRunButton({ todo, agent, projectLabel, shown }: TodoRunButtonProps) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const usual = useLastTodoPlace();
  const runWith = (next: string) => {
    setOpen(false);
    rememberTodoAgent(next);
    void runTodoAsUsual(todo, next);
  };
  const runIn = (place: TodoPlace) => {
    setOpen(false);
    void runTodoIn(todo, agent, place);
  };
  return (
    <>
    <TodoAgentMenu
      open={open}
      onClose={() => setOpen(false)}
      current={agent}
      onPick={runWith}
      anchor={(ref) => (
        <div
          ref={ref}
          className={`inline-flex h-7 shrink-0 items-stretch ${
            shown || open || picking ? "" : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
          }`}
        >
          <button type="button" onClick={() => runWith(agent)} title={runHint(agent, usual, projectLabel)} className={TODO_RUN_FACE}>
            <Play size={11} fill="currentColor" aria-hidden />
            Run with {shortAgent(agent)}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Choose the agent and where"
            aria-haspopup="menu"
            aria-expanded={open}
            className={TODO_RUN_CARET}
          >
            <ChevronDown size={12} aria-hidden />
          </button>
        </div>
      )}
    >
      {PLACES.filter((p) => p.place !== usual).map((p) => (
        <ContextMenuItem
          key={p.place}
          label={p.label}
          description={p.description}
          icon={<p.icon size={13} strokeWidth={1.5} />}
          onClick={() => runIn(p.place)}
        />
      ))}
      <div className="my-1 h-px bg-[var(--border)]" />
      <ContextMenuItem
        label="Send to an open tab"
        description="Waits in its prompt box to be sent"
        icon={<ForwardIcon size={13} />}
        onClick={() => {
          setOpen(false);
          setPicking(true);
        }}
      />
    </TodoAgentMenu>
    {picking && <TodoTabPicker todo={todo} onClose={() => setPicking(false)} />}
    </>
  );
}
