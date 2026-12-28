import { providerMeta } from "../../agentStatus";
import { MAIN_LOGIN } from "../../claudePoolText";
import { formatCost } from "../../jobsFormat";
import { contextLow, contextTokens } from "../../conversation/contextMeter";
import { useAgentLimits } from "../../hooks/useAgentLimits";
import { peerSlugOf } from "../../peer/markers";
import { limitsEntryFor } from "../../sendLater/limitReset";
import type { TerminalUsage } from "../../store/conversationUsage";
import { useTerminalClaudeAccount } from "../../store/terminalClaudeAccounts";
import { useTerminalCodexAccount } from "../../store/terminalCodexAccounts";

const ROW = "flex items-baseline justify-between gap-4";

// What the context meter says in full: how much of the window is left and
// used, what the session has cost where the agent says, and how far into its
// plan's week the account is.
export function ConversationContextCard({ read }: { read: TerminalUsage }) {
  const { usage, provider, projectName, terminalId } = read;
  const { limits } = useAgentLimits(peerSlugOf(projectName));
  const claudeAccount = useTerminalClaudeAccount(provider === "claude" ? terminalId : null);
  const codexAccount = useTerminalCodexAccount(provider === "codex" ? terminalId : null);
  const account = (provider === "codex" ? codexAccount : claudeAccount) ?? MAIN_LOGIN;
  const weekly = limitsEntryFor(limits, provider, account)?.weekly;
  const name = providerMeta(provider).short;
  const low = contextLow(usage);
  return (
    <div className="flex w-64 flex-col gap-2 p-3 text-xs text-[var(--text-secondary)]">
      <div className={ROW}>
        <span className="font-semibold text-[var(--text-primary)]">Context</span>
        <span className={low ? "font-semibold text-[var(--accent-amber-text)]" : "text-[var(--text-primary)]"}>
          {usage.left}% left
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--text-primary)_12%,transparent)]">
        <div
          className={`h-full rounded-full ${low ? "bg-[var(--accent-amber)]" : "bg-[var(--text-secondary)]"}`}
          style={{ width: `${100 - usage.left}%` }}
        />
      </div>
      <p className="text-[var(--text-muted)]">{contextTokens(usage)} used</p>
      {usage.cost !== undefined && (
        <div className={ROW}>
          <span>This session</span>
          <span className="tabular-nums text-[var(--text-primary)]">{formatCost(usage.cost)}</span>
        </div>
      )}
      {weekly && (
        <div className={ROW}>
          <span>{name} plan, this week</span>
          <span className="tabular-nums text-[var(--text-primary)]">{Math.round(weekly.usedPercent)}% used</span>
        </div>
      )}
      <p className="border-t border-[var(--border)] pt-2 text-[var(--text-muted)]">
        {name} compacts the conversation on its own when context runs low.
      </p>
    </div>
  );
}
