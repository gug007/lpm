import { useState } from "react";
import { Gauge, PauseCircle } from "lucide-react";
import { agentLabel, limitAgents, type AIRetry } from "../aiLimit";
import { otherClaudeModel } from "../limitModels";
import { limitStopDetail, limitStopHeadline, limitStopReset, type LimitStop } from "../claudeLimitStop";
import { projectPinned } from "../claudeProjectPool";
import { useClaudeAccountsOf } from "../hooks/useClaudeAccountsOf";
import { useNow } from "../hooks/useNow";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "../store/app";
import { openClaudeAccountSettings } from "../store/claudeAccountPin";
import type { AICLI } from "../types";
import { AILimitMenu } from "./AILimitMenu";
import { ChevronDownIcon, XIcon } from "./icons";
import { ContextMenuShell } from "./ui/ContextMenuShell";

const PRIMARY =
  "inline-flex h-[26px] shrink-0 items-center rounded-[7px] bg-[var(--text-primary)] px-2.5 text-[12px] font-semibold text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:opacity-40";
const SECONDARY =
  "inline-flex h-[26px] shrink-0 items-center gap-1 rounded-[7px] border px-2.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40";

interface AILimitStripProps {
  stop: LimitStop;
  // The project the run is for: its machine's accounts are the ones offered.
  projectName: string;
  // What the buttons do: "Generate", "Name it", "Continue", "Retry".
  verb?: string;
  // The agents installed where the run goes.
  installed: Record<string, boolean>;
  disabled?: boolean;
  // Narrow dialogs: the headline and buttons, without the usage line.
  compact?: boolean;
  onRetry: (retry: AIRetry) => void;
  onDismiss: () => void;
}

interface Choice {
  label: string;
  retry: AIRetry;
}

/** Under a run that stopped at its Claude account's limit: which account ran
 *  out and when it resets, a button for the account with room (or another
 *  agent once every account is out), and the rest behind a menu. After another
 *  agent's limit, Claude Code first, its accounts and the other agents in the
 *  menu. Nothing runs until a click. */
export function AILimitStrip({
  stop,
  projectName,
  verb = "Generate",
  installed,
  disabled,
  compact,
  onRetry,
  onDismiss,
}: AILimitStripProps) {
  const now = useNow(true, 60000);
  const machine = useClaudeAccountsOf(projectName);
  const projects = useAppStore((s) => s.projects);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const project = projects.find((p) => p.name === projectName);
  const pinned = !!project && projectPinned(project, projects);
  const switching = !!machine?.pool?.active && machine.accounts.length > 0 && stop.kind !== "hold";
  const agents = limitAgents(stop, installed);

  const primary = primaryChoice(stop, verb, pinned, agents);
  const menuAgents = stop.offer || stop.kind === "model" || !primary?.retry.cli ? agents : agents.slice(1);
  const onClaude = !!stop.agent && !!installed.claude;
  const menuAccounts = switching && (!!stop.offer || stop.kind === "model" || onClaude);
  const hasMenu = menuAccounts || menuAgents.length > 0;
  const tone = stop.kind === "model" ? "var(--accent-amber)" : "var(--accent-red)";
  const reset = limitStopReset(stop, now);

  return (
    <div
      role="status"
      className="flex flex-col gap-2 rounded-[10px] border p-2.5 text-[12px]"
      style={{
        borderColor: `color-mix(in srgb, ${tone} 40%, var(--border))`,
        background: `color-mix(in srgb, ${tone} 7%, var(--bg-secondary))`,
      }}
    >
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px]"
          style={{ color: tone, background: `color-mix(in srgb, ${tone} 14%, transparent)` }}
        >
          {stop.kind === "hold" ? <PauseCircle size={15} /> : <Gauge size={15} />}
        </span>
        <span className="min-w-0 flex-1 pt-px">
          <span className="font-semibold text-[var(--text-primary)]">{limitStopHeadline(stop)}</span>
          {reset && <span className="text-[var(--text-secondary)]"> · {reset}</span>}
          {!compact && (
            <span className="mt-0.5 block text-[11.5px] text-[var(--text-secondary)]">
              {stripDetail(stop, pinned, now)}
            </span>
          )}
        </span>
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      </div>
      {(primary || hasMenu || stop.kind === "hold") && (
        <div className="flex flex-wrap items-center gap-1.5 pl-[38px]">
          {primary && (
            <button type="button" disabled={disabled} onClick={() => onRetry(primary.retry)} className={PRIMARY}>
              {primary.label}
            </button>
          )}
          {hasMenu && (
            <button
              type="button"
              disabled={disabled}
              aria-expanded={!!menuAnchor}
              onClick={(e) => setMenuAnchor(menuAnchor ? null : e.currentTarget)}
              className={SECONDARY}
              style={{ borderColor: `color-mix(in srgb, ${tone} 30%, var(--border))` }}
            >
              {menuAccounts && !stop.agent ? "Other account" : "Other AI"}
              <ChevronDownIcon />
            </button>
          )}
          {stop.kind === "hold" && (
            <button
              type="button"
              onClick={() => openClaudeAccountSettings(peerSlugOf(projectName))}
              className={SECONDARY}
              style={{ borderColor: `color-mix(in srgb, ${tone} 30%, var(--border))` }}
            >
              Open settings
            </button>
          )}
        </div>
      )}
      {menuAnchor && (
        <ContextMenuShell anchor={menuAnchor} trigger={menuAnchor} onClose={() => setMenuAnchor(null)}>
          <AILimitMenu
            projectName={projectName}
            stop={stop}
            accounts={menuAccounts}
            agents={menuAgents}
            verb={verb}
            onPick={onRetry}
            onClose={() => setMenuAnchor(null)}
          />
        </ContextMenuShell>
      )}
    </div>
  );
}

// The account with room, a Claude model the limit leaves open, or once every
// account is out, the first other agent.
function primaryChoice(stop: LimitStop, verb: string, pinned: boolean, agents: AICLI[]): Choice | null {
  if (stop.kind === "model") {
    const other = otherClaudeModel(stop.model);
    return { label: `${verb} with ${other.label}`, retry: { model: other.value, by: `Claude ${other.label}` } };
  }
  if (stop.offer) {
    const by = stop.offer.label;
    return { label: `${verb} on ${by}${pinned ? " once" : ""}`, retry: { account: stop.offer.account, by } };
  }
  const agent = agents[0];
  return agent ? { label: `${verb} with ${agentLabel(agent)}`, retry: { cli: agent, model: "", by: agentLabel(agent) } } : null;
}

function stripDetail(stop: LimitStop, pinned: boolean, now: number): string {
  if (stop.kind === "model") return "This account still works with other models.";
  if (stop.offer && pinned) {
    return `This project always uses ${stop.accountLabel}. ${stop.offer.label} has room for just this one.`;
  }
  return limitStopDetail(stop, now);
}
