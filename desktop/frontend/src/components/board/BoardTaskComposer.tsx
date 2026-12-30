import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Play } from "lucide-react";
import { isImeComposing } from "../../imeComposing";
import { agentName } from "../../agentHandoff";
import { addBoardTask, runBoardTask } from "../../boardTasks";
import { useLastTodoAgent } from "../../hooks/useLastTodoAgent";
import { keyName } from "../../keys";
import { toast } from "../../notifications/toast";
import { isMac } from "../../platform";
import { primaryHint } from "../../shortcutHints";
import { useBoardTasks } from "../../store/boardTasks";
import { errorText } from "../../todoRun";
import { rememberTodoAgent } from "../../todoRunChoices";
import { AI_CLI_OPTIONS } from "../../types";
import { AgentGlyph } from "../terminal/AgentGlyph";
import type { TodoProjectOption } from "../todos/useTodoProjects";
import { AnchoredSelect } from "../ui/AnchoredSelect";
import { choiceClass } from "./boardChoice";

interface BoardTaskComposerProps {
  projects: TodoProjectOption[];
  projectLabel: (name: string) => string;
  /** The project it's for until another is picked, "" for none. */
  home: string;
  /** The first to-do up next, which the new one goes before. */
  first: string | undefined;
  onClose: () => void;
}

// Side by side even in the narrowest lane.
const WAY_CLASS = "flex-auto justify-center whitespace-nowrap px-1.5!";
const AGENTS = AI_CLI_OPTIONS.map((o) => o.value);

/** Writes a task down on the board: added to the to-dos, or run at once. */
export function BoardTaskComposer({ projects, projectLabel, home, first, onClose }: BoardTaskComposerProps) {
  const { text, project: picked } = useBoardTasks((s) => s.draft);
  const agent = useLastTodoAgent();
  const [saving, setSaving] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const names = projects.map((p) => p.name);
  const project = [picked, home].find((name) => name && names.includes(name)) ?? "";
  const ready = text.trim() !== "" && project !== "" && !saving;
  // After what a kept draft already says.
  useEffect(() => {
    const el = field.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const write = (draft: Partial<{ text: string; project: string | null }>) =>
    useBoardTasks.setState((s) => ({ draft: { ...s.draft, ...draft } }));
  const save = async (run: boolean) => {
    if (!ready) return;
    setSaving(true);
    try {
      await (run ? runBoardTask(project, text.trim(), agent, first) : addBoardTask(project, text.trim(), first));
      write({ text: "" });
      onClose();
    } catch (e) {
      toast.error(`Couldn't add the to-do: ${errorText(e)}`);
      setSaving(false);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "Enter" && !e.shiftKey && !isImeComposing(e)) {
      e.preventDefault();
      void save(isMac ? e.metaKey : e.ctrlKey);
    }
  };
  const missing = project === "" ? "Pick a project first" : undefined;

  return (
    <div
      role="group"
      aria-label="New task"
      className="flex min-w-0 flex-col gap-2 rounded-xl border border-[var(--text-muted)] bg-[var(--bg-secondary)] p-2"
    >
      <textarea
        ref={field}
        rows={3}
        value={text}
        onChange={(e) => write({ text: e.target.value })}
        onKeyDown={onKeyDown}
        placeholder="What should be done?"
        aria-label="What should be done"
        className="max-h-60 w-full resize-none bg-transparent text-[12.5px] leading-snug text-[var(--text-primary)] outline-none [field-sizing:content] px-0.5 placeholder:text-[var(--text-muted)]"
      />
      <div className="flex min-w-0 gap-1">
        <AnchoredSelect
          value={project}
          options={project ? names : ["", ...names]}
          onChange={(name) => {
            write({ project: name || null });
            field.current?.focus();
          }}
          label={(name) => (name ? projectLabel(name) : "Project")}
          ariaLabel="Project for the new task"
          triggerClassName="min-w-0 flex-1 pl-2! pr-1.5!"
        />
        <AnchoredSelect
          value={agent}
          options={AGENTS as string[]}
          onChange={(cli) => {
            rememberTodoAgent(cli);
            field.current?.focus();
          }}
          label={agentName}
          renderValue={(cli) => <AgentGlyph agent={cli as (typeof AGENTS)[number]} size={13} />}
          ariaLabel={`Runs with ${agentName(agent)}`}
          panelWidth={180}
          triggerClassName="shrink-0 pl-2! pr-1.5!"
        />
      </div>
      <div className="flex min-w-0 flex-wrap gap-1">
        <button
          type="button"
          className={`${choiceClass(true)} ${WAY_CLASS}`}
          disabled={!ready}
          title={missing ?? `Save it for later (${keyName("Enter", isMac)})`}
          onClick={() => void save(false)}
        >
          Add to to-do
        </button>
        <button
          type="button"
          className={`${choiceClass(false)} ${WAY_CLASS}`}
          disabled={!ready}
          title={missing ?? `Start ${agentName(agent)} on it now, in its own copy of the project (${primaryHint("Enter")})`}
          onClick={() => void save(true)}
        >
          <Play size={9} fill="currentColor" aria-hidden />
          Run it
        </button>
      </div>
    </div>
  );
}
