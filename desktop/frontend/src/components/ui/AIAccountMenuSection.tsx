import { accountLabel, MAIN_LOGIN } from "../../claudePoolText";
import { useAgentLimits } from "../../hooks/useAgentLimits";
import { useClaudeAccountsOf } from "../../hooks/useClaudeAccountsOf";
import { useNow } from "../../hooks/useNow";
import { peerSlugOf } from "../../peer/markers";
import { accountMeters } from "../../sidebarUsage";
import { ClaudeAccountMenuRow } from "../ClaudeAccountMenuRow";
import { CheckIcon } from "../icons";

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
 *  its 5-hour and weekly usage. Only where account switching is on. */
export function AIAccountMenuSection({ projectName, selected, onSelect, onClose }: AIAccountChoice) {
  const machine = useClaudeAccountsOf(projectName);
  const { limits } = useAgentLimits(peerSlugOf(projectName));
  const now = useNow(true, 60000);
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
      <button
        type="button"
        onClick={pick(null)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[11px] text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:bg-[var(--bg-hover)]"
      >
        <span className="min-w-0 flex-1 truncate">Auto: the one with room</span>
        <span className="flex w-3 shrink-0 justify-end text-[var(--text-muted)]">{selected === null && <CheckIcon />}</span>
      </button>
      {ids.map((id) => {
        const signedIn = machine.statuses[id]?.signedIn !== false;
        return (
          <ClaudeAccountMenuRow
            key={id}
            label={label(id)}
            signedIn={signedIn}
            meters={accountMeters(limits, id, now)}
            current={selected === id}
            disabled={!signedIn}
            onClick={pick(id)}
          />
        );
      })}
    </div>
  );
}
