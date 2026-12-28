import { MAIN_LOGIN, accountLabel } from "../../claudePoolText";
import { useClaudeAccountsOf } from "../../hooks/useClaudeAccountsOf";
import { useMenuAccountUsage } from "../../hooks/useMenuAccountUsage";
import { peerSlugOf } from "../../peer/markers";
import { useTerminalClaudeAccount } from "../../store/terminalClaudeAccounts";
import { AccountMenuRow } from "../AccountMenuRow";

interface TabClaudeAccountListProps {
  projectName: string;
  terminalId: string;
  // A turn in progress is interrupted, then carried on on the new account.
  working: boolean;
  // So is one that waits for an answer, whose question goes with it.
  waiting?: boolean;
  onPick: (account: string, label: string) => void;
  onClose: () => void;
}

/** The accounts a Claude tab can continue its conversation on, each with its
 *  usage, the one it runs as checked. */
export function TabClaudeAccountList({
  projectName,
  terminalId,
  working,
  waiting = false,
  onPick,
  onClose,
}: TabClaudeAccountListProps) {
  const machine = useClaudeAccountsOf(projectName);
  const current = useTerminalClaudeAccount(terminalId);
  const { usageOf, reserve } = useMenuAccountUsage(peerSlugOf(projectName), "claude", machine?.pool?.switchAt);
  if (!machine) return null;
  const { accounts, statuses, pool } = machine;
  const label = (id: string) => accountLabel(id, pool, accounts);
  const pick = (id: string) => () => {
    if (id !== current) onPick(id, label(id));
    onClose();
  };

  const onto = waiting
    ? "Close this question and continue on"
    : working
      ? "Interrupt this turn and continue it on"
      : "Continue this conversation on";

  return (
    <div className="w-64">
      <div className="px-3 pb-1 pt-1 text-[10px] text-[var(--text-muted)]">
        {onto}
      </div>
      {[MAIN_LOGIN, ...accounts.map((a) => a.id)].map((id) => {
        const signedIn = statuses[id]?.signedIn !== false;
        const isCurrent = id === current;
        const sameAs = statuses[id]?.sameAs;
        return (
          <AccountMenuRow
            tool="claude"
            key={id}
            label={label(id)}
            signedIn={signedIn}
            usage={usageOf(id)}
            reserve={reserve}
            current={isCurrent}
            currentTag="this tab"
            sameAsName={sameAs && label(sameAs)}
            disabled={!isCurrent && !signedIn}
            onClick={pick(id)}
          />
        );
      })}
    </div>
  );
}
