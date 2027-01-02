import type { BusyClaudeTabs } from "../hooks/useBusyClaudeTabs";
import { tabNames, useTabNames } from "../hooks/useTabNames";
import type { ClaudeTabOnAccount, ProjectTabsOnAccount } from "../store/claudeAccountPick";

interface ClaudeTabAccountListProps {
  project: ProjectTabsOnAccount;
  // Named above its tabs when the question is about more than one project.
  heading?: string;
  // The account the tabs would move to.
  account: string;
  labelOf: (account: string) => string;
  busy: BusyClaudeTabs;
  ticked: string[];
  onToggle: (tab: string) => void;
}

/** One project's Claude tabs in the question about moving them: the account
 *  each runs on, and a tick for those that go along. */
export function ClaudeTabAccountList({
  project,
  heading,
  account,
  labelOf,
  busy,
  ticked,
  onToggle,
}: ClaudeTabAccountListProps) {
  const { projectName, tabs, selected } = project;
  const ids = tabs.map((t) => t.id);
  const shown = useTabNames(projectName, ids);
  const names = project.names ? tabNames(project.names, ids) : shown;

  const doing = ({ id, closed }: ClaudeTabOnAccount) => {
    if (closed) return "not running";
    if (busy.waiting.has(id)) return "waiting for your answer";
    return busy.working.has(id) ? "working" : "idle";
  };

  return (
    <div>
      {heading && (
        <div className="truncate px-3 pb-0.5 pt-2 text-[11px] text-[var(--text-muted)]">
          {heading}
          {project.own && " · keeps its own account setting for new sessions"}
        </div>
      )}
      {tabs.map((t, i) => {
        const already = t.from === account;
        const isSelected = t.id === selected;
        return (
          <label
            key={t.id}
            className={`flex items-center gap-2.5 px-3 py-2 ${i > 0 ? "border-t border-[var(--border)]" : ""} ${isSelected ? "bg-[var(--bg-secondary)]" : ""} ${already ? "text-[var(--text-muted)]" : "cursor-pointer text-[var(--text-primary)]"}`}
          >
            <input
              type="checkbox"
              checked={already || ticked.includes(t.id)}
              disabled={already}
              onChange={() => onToggle(t.id)}
              className="accent-[var(--text-primary)]"
            />
            <span className="min-w-0 flex-1 truncate">{names[i]}</span>
            {isSelected && (
              <span className="rounded bg-[var(--bg-active)] px-1.5 py-px text-[10px] text-[var(--text-primary)]">
                Selected
              </span>
            )}
            <span className="shrink-0 text-xs text-[var(--text-secondary)]">
              {already
                ? `Already on ${labelOf(account)}`
                : `${t.from ? labelOf(t.from) : "Another account"} · ${doing(t)}`}
            </span>
          </label>
        );
      })}
    </div>
  );
}
