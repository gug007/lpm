import { startCodexLogin, type MachineCodexAccounts } from "../peer/hostCodex";
import { sameLoginOf } from "../store/accounts";
import { codexAccountLabel, useCodexAccountsStore } from "../store/codexAccounts";
import type { CodexAccount } from "../types";
import { AccountLoginModal } from "./AccountLoginModal";

interface CodexAccountSignInProps {
  // The paired machine the account is on; null for this computer.
  host: string | null;
  machine: MachineCodexAccounts;
  account: CodexAccount;
  onClose: (signedIn: boolean) => void;
}

/** The sign-in window for one Codex account. */
export function CodexAccountSignIn({ host, machine, account, onClose }: CodexAccountSignInProps) {
  const load = useCodexAccountsStore((s) => s.load);
  const { statuses, usage } = machine;
  const status = statuses[account.id];
  const same = sameLoginOf(account.id, statuses);
  return (
    <AccountLoginModal
      tool="codex"
      account={account}
      startLogin={(id) => startCodexLogin(host, id)}
      status={{
        signedIn: status?.signedIn ?? false,
        email: status?.email ?? "",
        planLabel: status?.plan ?? "",
        sameAsName: same && codexAccountLabel(same, machine),
      }}
      projects={usage[account.id]}
      refresh={() => load(host)}
      onClose={onClose}
    />
  );
}
