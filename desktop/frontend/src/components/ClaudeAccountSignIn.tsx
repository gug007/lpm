import { accountLabel } from "../claudePoolText";
import { sameLoginOf } from "../store/accounts";
import type { ClaudeAccount } from "../types";
import { AccountLoginModal } from "./AccountLoginModal";
import type { ClaudeAccountsSource } from "./settings/useClaudeAccountsSource";

interface ClaudeAccountSignInProps {
  source: ClaudeAccountsSource;
  account: ClaudeAccount;
  onClose: (signedIn: boolean) => void;
}

/** The sign-in window for one Claude account, on the machine `source` reads. */
export function ClaudeAccountSignIn({ source, account, onClose }: ClaudeAccountSignInProps) {
  const { accounts, statuses, usage, pool } = source;
  const inPool = pool?.accounts.find((a) => a.id === account.id);
  const status = statuses[account.id];
  const same = sameLoginOf(account.id, statuses);
  return (
    <AccountLoginModal
      tool="claude"
      account={account}
      startLogin={source.startLogin}
      status={{
        signedIn: inPool?.signedIn ?? status?.signedIn ?? false,
        email: inPool?.email || status?.email || "",
        planLabel: inPool?.planLabel ?? "",
        sameAsName: same && accountLabel(same, pool, accounts),
      }}
      projects={usage[account.id]}
      refresh={source.refresh}
      onClose={onClose}
    />
  );
}
