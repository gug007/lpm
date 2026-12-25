import { accountLabel, MAIN_LOGIN } from "../../claudePoolText";
import { useClaudeAccountsOf } from "../../hooks/useClaudeAccountsOf";
import { useMenuAccountUsage } from "../../hooks/useMenuAccountUsage";
import { peerSlugOf } from "../../peer/markers";
import { AccountMenuRow } from "../AccountMenuRow";
import { ContextMenuItem } from "./ContextMenuItem";

export interface AIAccountChoice {
  // The project the runs are for: its machine's accounts are the ones offered.
  projectName: string;
  // null leaves it to the project's accounts.
  selected: string | null;
  onSelect: (account: string | null) => void;
  // Closes the menu it sits in.
  onClose: () => void;
}

/** The top of the Generate menu while Claude writes: Auto, the account the
 *  project's accounts pick, or one of them for this window's runs, each with
 *  its usage. Only where account switching is on. */
export function AIAccountMenuSection({ projectName, selected, onSelect, onClose }: AIAccountChoice) {
  const machine = useClaudeAccountsOf(projectName);
  const { usageOf, reserve } = useMenuAccountUsage(peerSlugOf(projectName), "claude", machine?.pool?.switchAt);
  if (!machine?.pool?.active || machine.accounts.length === 0) return null;
  const ids = [MAIN_LOGIN, ...machine.accounts.map((a) => a.id)];
  const label = (id: string) => accountLabel(id, machine.pool, machine.accounts);
  const pick = (id: string | null) => () => {
    onClose();
    onSelect(id);
  };

  return (
    <div className="-mx-1.5 border-b border-[var(--border)] pb-1.5 mb-1">
      <div className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        Claude account
      </div>
      <ContextMenuItem label="Auto: the one with room" selected={selected === null} onClick={pick(null)} />
      {ids.map((id) => {
        const signedIn = machine.statuses[id]?.signedIn !== false;
        return (
          <AccountMenuRow
            tool="claude"
            key={id}
            label={label(id)}
            signedIn={signedIn}
            usage={usageOf(id)}
            reserve={reserve}
            current={selected === id}
            disabled={!signedIn}
            onClick={pick(id)}
          />
        );
      })}
    </div>
  );
}
