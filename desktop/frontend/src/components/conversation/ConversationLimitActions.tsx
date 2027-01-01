import { useState } from "react";
import { useLimitSwitchOffer } from "../../hooks/useLimitSwitchOffer";
import { ChevronDownIcon } from "../icons";
import { TabClaudeAccountList } from "../terminal/TabClaudeAccountList";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { ConversationLimitAgents } from "./ConversationLimitAgents";
import { ConversationLimitReset } from "./ConversationLimitReset";
import { LINK_BUTTON, PILL_BUTTON, QUIET_BUTTON, useConversationScope, type AccountMove } from "./conversationScope";

interface ConversationLimitActionsProps {
  accounts: AccountMove;
  /** What can be done on the same account. */
  instead: { label: string; run: () => void };
  /** It's offered beside an account with room too, and not only without one. */
  always?: boolean;
  /** When the limit resets, to go on by itself then: null where the agent didn't say, absent where it waits by itself. */
  resetsAt?: number | null;
}

// Under a turn the account's plan limit stopped: carry the conversation on on
// the account with the most room, or pick another, or let it go on by itself at
// the reset. With no account that has room, another agent can go on now, and
// trying again on the same account, which only fails again, is offered.
export function ConversationLimitActions({ accounts, instead, always, resetsAt }: ConversationLimitActionsProps) {
  const { projectName, showTerminal, continueIn } = useConversationScope();
  const offer = useLimitSwitchOffer(projectName, accounts.terminalId);
  const waitable = !!resetsAt && resetsAt > Date.now();
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {offer && (
        <button type="button" onClick={() => accounts.move(offer.account, offer.label)} className={PILL_BUTTON}>
          Continue on {offer.label}
        </button>
      )}
      {resetsAt !== undefined && <ConversationLimitReset terminalId={accounts.terminalId} resetsAt={resetsAt} />}
      {!offer && continueIn && <ConversationLimitAgents onPick={continueIn} />}
      {(!offer || always) && (
        <button type="button" onClick={instead.run} className={offer || waitable || continueIn ? QUIET_BUTTON : PILL_BUTTON}>
          {instead.label}
        </button>
      )}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={!!menuAnchor}
        onClick={(e) => setMenuAnchor(menuAnchor ? null : e.currentTarget)}
        className={QUIET_BUTTON}
      >
        Other account
        <ChevronDownIcon />
      </button>
      <button type="button" onClick={showTerminal} className={LINK_BUTTON}>
        Show terminal
      </button>
      {menuAnchor && (
        <ContextMenuShell anchor={menuAnchor} side="top" onClose={() => setMenuAnchor(null)}>
          <TabClaudeAccountList
            projectName={projectName}
            terminalId={accounts.terminalId}
            working={false}
            onPick={accounts.move}
            onClose={() => setMenuAnchor(null)}
          />
        </ContextMenuShell>
      )}
    </div>
  );
}
