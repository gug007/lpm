import { useTabNames } from "../hooks/useTabNames";
import type { ProjectTabsOnAccount } from "../store/claudeAccountPick";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";

interface ClaudeTabAccountListProps {
  project: ProjectTabsOnAccount;
  // Named above its tabs when the question is about more than one project.
  heading?: string;
  // The account the tabs would move to.
  account: string;
  labelOf: (account: string) => string;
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
  ticked,
  onToggle,
}: ClaudeTabAccountListProps) {
  const { projectName, tabs, selected } = project;
  const claudeTabs = useProjectClaudeTabs((s) => s.byProject[projectName]);
  const names = useTabNames(
    projectName,
    tabs.map((t) => t.id),
  );

  const doing = (id: string) => {
    if (claudeTabs?.waiting.includes(id)) return "waiting for your answer";
    return claudeTabs?.working.includes(id) ? "working" : "idle";
  };

  return (
    <div>
      {heading && <div className="truncate px-3 pb-0.5 pt-2 text-[11px] text-[var(--text-muted)]">{heading}</div>}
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
                : `${t.from ? labelOf(t.from) : "Another account"} · ${doing(t.id)}`}
            </span>
          </label>
        );
      })}
    </div>
  );
}
