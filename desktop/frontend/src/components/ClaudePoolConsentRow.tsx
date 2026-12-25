import { isOrgAccount } from "../claudeOrgAccount";
import type { PoolAccount } from "../store/claudePool";
import { AccountDetail } from "./AccountDetail";

interface ClaudePoolConsentRowProps {
  label: string;
  account?: PoolAccount;
  // The other account signed in as the same Claude login, by name.
  sameAsName?: string;
  mine: boolean;
  // Why it can't be ticked right now.
  blocked?: string;
  onChange: (mine: boolean) => void;
}

/** One account in the switching question, with the "Only mine" box only the
 *  person can tick. */
export function ClaudePoolConsentRow({ label, account, sameAsName, mine, blocked, onChange }: ClaudePoolConsentRowProps) {
  return (
    <label
      title={blocked}
      className={`flex items-center gap-3 px-3 py-2 text-[12.5px] ${blocked ? "" : "cursor-pointer"}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[var(--text-primary)]">
          {label}
          {account?.planLabel && (
            <span className="ml-1.5 rounded border border-[var(--border)] px-1 text-[9px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {account.planLabel}
            </span>
          )}
        </span>
        <span className="block text-[11px] wrap-anywhere text-[var(--text-muted)]">
          <AccountDetail signedIn email={account?.email} sameAsName={sameAsName} />
        </span>
        {account && isOrgAccount(account) && (
          <span className="block text-[11px] text-[var(--accent-amber-text)]">
            Not a personal plan. Its use counts against, and can be billed to, its organization.
          </span>
        )}
      </span>
      <span
        className={`flex shrink-0 items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)] ${blocked ? "opacity-50" : ""}`}
      >
        <input type="checkbox" checked={mine} disabled={!!blocked} onChange={(e) => onChange(e.target.checked)} />
        Only mine
      </span>
    </label>
  );
}
