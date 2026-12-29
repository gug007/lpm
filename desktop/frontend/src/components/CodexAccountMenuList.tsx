import { MAIN_LOGIN } from "../claudePoolText";
import { useMenuAccountUsage } from "../hooks/useMenuAccountUsage";
import type { MachineCodexAccounts } from "../peer/hostCodex";
import { codexNeedsSignIn } from "../store/accountSignIn";
import { codexAccountLabel } from "../store/codexAccounts";
import { AccountMenuRow } from "./AccountMenuRow";

interface CodexAccountMenuListProps {
  // The paired machine the accounts are on; null for this computer.
  host: string | null;
  machine: MachineCodexAccounts;
  // The account picked: "" for the main login, undefined for none of them.
  picked?: string;
  onPick: (account: string) => void;
  onClose: () => void;
}

/** The rows of "Codex account ▸": the main login, then each added account, with
 *  its usage beside it. */
export function CodexAccountMenuList({ host, machine, picked, onPick, onClose }: CodexAccountMenuListProps) {
  const { accounts, statuses } = machine;
  const { usageOf, reserve } = useMenuAccountUsage(host, "codex");

  // Sessions of a project whose account is gone start on the main login.
  const pickedRemoved = !!picked && !accounts.some((a) => a.id === picked);

  return (
    <>
      {["", ...accounts.map((a) => a.id)].map((account) => {
        const id = account || MAIN_LOGIN;
        const sameAs = statuses[id]?.sameAs;
        return (
          <AccountMenuRow
            key={id}
            tool="codex"
            label={codexAccountLabel(id, machine)}
            signedIn={statuses[id]?.signedIn !== false}
            signsIn={codexNeedsSignIn(machine, id)}
            usage={usageOf(id)}
            reserve={reserve}
            current={picked === account}
            currentTag="in use"
            sameAsName={sameAs && codexAccountLabel(sameAs, machine)}
            onClick={() => onPick(account)}
          />
        );
      })}
      {pickedRemoved && (
        <AccountMenuRow
          tool="codex"
          label={codexAccountLabel(picked, machine)}
          signedIn={statuses[MAIN_LOGIN]?.signedIn !== false}
          usage={usageOf(MAIN_LOGIN)}
          reserve={reserve}
          current
          currentTag="uses main login"
          onClick={onClose}
        />
      )}
    </>
  );
}
