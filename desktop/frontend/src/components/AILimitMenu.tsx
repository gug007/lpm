import { agentName } from "../agentHandoff";
import type { AIRetry } from "../aiLimit";
import { accountLabel, MAIN_LOGIN } from "../claudePoolText";
import type { LimitStop } from "../claudeLimitStop";
import { useClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { useMenuAccountUsage } from "../hooks/useMenuAccountUsage";
import { peerSlugOf } from "../peer/markers";
import { openClaudeAccountSettings } from "../store/claudeAccountPin";
import type { AICLI } from "../types";
import { AccountMenuRow } from "./AccountMenuRow";
import { SettingsIcon } from "./icons";
import { TabAgentList } from "./terminal/TabAgentList";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";

interface AILimitMenuProps {
  projectName: string;
  stop: LimitStop;
  // Offer the project's Claude accounts; off where switching isn't on.
  accounts: boolean;
  // The other agents installed where the run goes.
  agents: AICLI[];
  verb: string;
  onPick: (retry: AIRetry) => void;
  onClose: () => void;
}

/** "Other account ▾" under a stopped run: the Claude accounts it can run on
 *  instead, each with its usage, then the other agents.
 *  After another agent's limit, the accounts run it on Claude Code. */
export function AILimitMenu({ projectName, stop, accounts, agents, verb, onPick, onClose }: AILimitMenuProps) {
  const machine = useClaudeAccountsOf(projectName);
  const slug = peerSlugOf(projectName);
  const { usageOf, reserve } = useMenuAccountUsage(slug, "claude", machine?.pool?.switchAt);
  const label = (id: string) => accountLabel(id, machine?.pool, machine?.accounts);
  const ids = accounts && machine ? [MAIN_LOGIN, ...machine.accounts.map((a) => a.id)] : [];
  const onClaude = stop.agent ? ({ cli: "claude", model: "" } as const) : {};
  const pick = (retry: AIRetry) => {
    onClose();
    onPick(retry);
  };

  return (
    <div className="w-64">
      {ids.length > 0 && (
        <>
          <div className="px-3 pb-1 pt-1 text-[10px] text-[var(--text-muted)]">
            {stop.agent ? `${verb} with Claude Code on` : `${verb} on`}
          </div>
          {ids.map((id) => {
            const signedIn = machine?.statuses[id]?.signedIn !== false;
            return (
              <AccountMenuRow
                tool="claude"
                key={id}
                label={label(id)}
                signedIn={signedIn}
                usage={usageOf(id)}
                reserve={reserve}
                current={id === stop.account}
                disabled={id === stop.account || !signedIn}
                onClick={() => pick({ ...onClaude, account: id, by: label(id) })}
              />
            );
          })}
        </>
      )}
      {agents.length > 0 && (
        <>
          {ids.length > 0 && <ContextMenuSeparator />}
          <div className="px-3 pb-1 pt-1 text-[10px] text-[var(--text-muted)]">Or write it with</div>
          <TabAgentList agents={agents} onPick={(cli) => pick({ cli, model: "", by: agentName(cli) })} onClose={() => {}} />
        </>
      )}
      {ids.length > 0 && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem
            label="Manage accounts…"
            icon={<SettingsIcon />}
            onClick={() => {
              onClose();
              openClaudeAccountSettings(slug);
            }}
          />
        </>
      )}
    </div>
  );
}
