import type { ProjectTabsOnAccount } from "../store/claudeAccountPick";
import { useProjectClaudeTabs } from "../store/projectClaudeTabs";
import { useTerminalTitles } from "../store/terminalTitles";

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
  const titles = useTerminalTitles((s) => s.byProject[projectName]);
  const claudeTabs = useProjectClaudeTabs((s) => s.byProject[projectName]);
  const order = Object.keys(titles ?? {});
  const names = tabs.map((t) => titles?.[t.id] || "Claude");
  // New Claude tabs share a name until their conversation gets a title, so
  // repeats say where the tab sits in the strip.
  const nameOf = (i: number) =>
    names.filter((n) => n === names[i]).length > 1 && order.includes(tabs[i].id)
      ? `${names[i]} · tab ${order.indexOf(tabs[i].id) + 1}`
      : names[i];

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
            <span className="min-w-0 flex-1 truncate">{nameOf(i)}</span>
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
