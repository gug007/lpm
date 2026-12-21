import { MAIN_LOGIN } from "../claudePoolText";
import { useAccountUsage } from "../hooks/useAccountUsage";
import type { MachineCodexAccounts } from "../peer/hostCodex";
import { codexAccountLabel } from "../store/codexAccounts";
import { AccountMenuRow } from "./AccountMenuRow";

interface CodexAccountMenuListProps {
  // The paired machine the accounts are on; null for this computer.
  host: string | null;
  machine: MachineCodexAccounts;
  // The account picked: "" for the main login, undefined for none of them.
  picked?: string;
  onPick: (account: string) => void;
}

/** The rows of "Codex account ▸": the main login, then each added account, with
 *  its usage beside it. */
export function CodexAccountMenuList({ host, machine, picked, onPick }: CodexAccountMenuListProps) {
  const { accounts, statuses } = machine;
  const usageOf = useAccountUsage(host, "codex");

  return ["", ...accounts.map((a) => a.id)].map((account) => {
    const id = account || MAIN_LOGIN;
    const sameAs = statuses[id]?.sameAs;
    return (
      <AccountMenuRow
        key={id}
        tool="codex"
        label={codexAccountLabel(id, accounts)}
        signedIn={statuses[id]?.signedIn !== false}
        usage={usageOf(id)}
        current={picked === account}
        currentTag="in use"
        sameAsName={sameAs && codexAccountLabel(sameAs, accounts)}
        onClick={() => onPick(account)}
      />
    );
  });
}
