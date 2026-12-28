import { pickSummary, ULTRACODE } from "../agentModelSwitch";
import type { SessionRun } from "../hooks/useSessionRuns";
import { useTabNames } from "../hooks/useTabNames";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import type { ProjectSessions } from "../store/sessionModelQuestion";
import { checkState } from "./checkState";

interface SessionModelListProps {
  project: ProjectSessions;
  heading: string;
  ticked: string[];
  runOf: (tab: string) => SessionRun;
  onToggle: (tab: string) => void;
  onToggleAll: (tabs: string[], on: boolean) => void;
}

/** One project's Claude sessions in the model dialog, under its name: what each
 *  one runs, and a tick for those to change. The tick on the name takes them all. */
export function SessionModelList({ project, heading, ticked, runOf, onToggle, onToggleAll }: SessionModelListProps) {
  const { projectName, ids } = project;
  const names = useTabNames(projectName, ids);
  const state = checkState(ids.filter((id) => ticked.includes(id)).length, ids.length);
  const working = useProjectClaudeTabs((s) => s.byProject[projectName]?.working);

  return (
    <div>
      <label className="flex cursor-pointer items-center gap-2.5 px-3 pb-0.5 pt-2 text-[11px] text-[var(--text-muted)]">
        <input
          type="checkbox"
          ref={(el) => {
            if (el) el.indeterminate = state === "some";
          }}
          checked={state === "all"}
          onChange={() => onToggleAll(ids, state !== "all")}
          className="accent-[var(--text-primary)]"
        />
        <span className="min-w-0 truncate">{heading}</span>
      </label>
      {ids.map((id, i) => {
        const { model, level, ultracode } = runOf(id);
        const runs = pickSummary("claude", { model, effort: level });
        return (
          <label
            key={id}
            className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 ${i > 0 ? "border-t border-[var(--border)]" : ""}`}
          >
            <input
              type="checkbox"
              checked={ticked.includes(id)}
              onChange={() => onToggle(id)}
              className="accent-[var(--text-primary)]"
            />
            <span className="min-w-0 flex-1 truncate">{names[i]}</span>
            <span className="shrink-0 text-xs text-[var(--text-secondary)]">
              {[runs, ultracode && ULTRACODE.label, working?.includes(id) ? "working" : "idle"].filter(Boolean).join(" · ")}
            </span>
          </label>
        );
      })}
    </div>
  );
}
