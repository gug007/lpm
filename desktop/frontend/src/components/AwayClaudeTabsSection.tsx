import { accountLabel, MAIN_LOGIN } from "../claudePoolText";
import type { BusyClaudeTabs } from "../hooks/useBusyClaudeTabs";
import { useKnownClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { useAppStore } from "../store/app";
import { pickAwayAccount, type AwayClaudeTabs } from "../store/awayClaudeTabs";
import { ClaudeTabAccountList } from "./ClaudeTabAccountList";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { AnchoredSelect } from "./ui/AnchoredSelect";

interface AwayClaudeTabsSectionProps {
  away: AwayClaudeTabs;
  // Whether the account changes there too.
  on: boolean;
  // What the account picked here is called.
  to: string;
  busy: BusyClaudeTabs;
  ticked: string[];
  onUse: (on: boolean) => void;
  onToggle: (tab: string) => void;
}

/** A connected computer in the question about moving tabs: whether the same
 *  projects there change account too, to which one, and their Claude tabs. */
export function AwayClaudeTabsSection({ away, on, to, busy, ticked, onUse, onToggle }: AwayClaudeTabsSectionProps) {
  const { slug, name, tabs, trouble, account, missing, projectNames } = away;
  const projects = useAppStore((s) => s.projects);
  const machine = useKnownClaudeAccountsOf(projectNames[0]);
  const label = (id: string) => accountLabel(id, machine?.pool ?? null, machine?.accounts);
  const signedIn = [MAIN_LOGIN, ...(machine?.accounts ?? []).map((a) => a.id)].filter(
    (id) => machine?.statuses[id]?.signedIn,
  );
  const left = (tabs ?? []).filter((p) => p.tabs.some((t) => t.from !== account));
  const note = trouble ?? (tabs ? null : "Checking…");

  return (
    <div>
      <div className="flex min-h-9 items-center gap-2.5 bg-[var(--bg-secondary)] px-3 py-1.5">
        <label className={`flex min-w-0 flex-1 items-center gap-2.5 ${account ? "cursor-pointer" : ""}`}>
          <input
            type="checkbox"
            checked={on}
            disabled={!account}
            onChange={() => onUse(!on)}
            className="accent-[var(--text-primary)]"
          />
          <span className="min-w-0 truncate font-medium text-[var(--text-primary)]">Also change on {name}</span>
        </label>
        {note && <span className="shrink-0 text-xs text-[var(--text-muted)]">{note}</span>}
        {tabs && signedIn.length > 0 && (
          <AnchoredSelect
            value={account ?? ""}
            options={signedIn}
            onChange={(id) => pickAwayAccount(slug, id)}
            label={label}
            placeholder="Choose an account"
            ariaLabel={`Claude account on ${name}`}
            triggerClassName="w-40"
          />
        )}
      </div>
      {missing && (
        <p className="border-t border-[var(--border)] px-3 py-2 text-xs text-[var(--text-muted)]">
          {to} isn't signed in there. Choose another account, or leave it as it is.
        </p>
      )}
      {account && (
        <div className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {left.map((p) => (
            <ClaudeTabAccountList
              key={p.projectName}
              project={p}
              heading={displayNameForProjectName(p.projectName, projects)}
              account={account}
              labelOf={label}
              busy={busy}
              ticked={ticked}
              onToggle={onToggle}
            />
          ))}
        </div>
      )}
    </div>
  );
}
