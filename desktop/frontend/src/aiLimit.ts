import { AILimitError } from "./aiLimitError";
import type { LimitStop } from "./claudeLimitStop";
import { limitStopHeadline, limitStopReset } from "./claudeLimitStop";
import { AI_CLI_OPTIONS, type AICLI } from "./types";

/** An agent's name, as menus show it ("Codex"). */
export function agentLabel(cli: AICLI): string {
  return AI_CLI_OPTIONS.find((o) => o.value === cli)?.label ?? cli;
}

export function aiLimitStop(err: unknown): LimitStop | null {
  return err instanceof AILimitError ? err.stop : null;
}

/** The installed agents a stopped run can move to: every one but the agent
 *  that ran out, so Claude Code comes first after another agent's limit. */
export function limitAgents(stop: LimitStop, installed: Record<string, boolean>): AICLI[] {
  const out = stop.agent ?? "claude";
  return AI_CLI_OPTIONS.map((o) => o.value).filter((cli) => cli !== out && !!installed[cli]);
}

/** How a stopped run is tried again: on another account, or with another
 *  agent or Claude model. */
export interface AIRetry {
  account?: string;
  // Who writes it, for the line under the result ("Personal", "Codex").
  by: string;
  cli?: AICLI;
  model?: string;
}

const SONNET = { value: "sonnet", label: "Sonnet" };
const OPUS = { value: "opus", label: "Opus" };

/** Another Claude model, for a run or a tab that hit one model's weekly limit;
 *  the phone is told the same (other_model in limit_ways.rs). */
export function otherClaudeModel(model?: string): { value: string; label: string } {
  const name = (model ?? "").toLowerCase();
  return name === "opus" || name === "fable" ? SONNET : OPUS;
}

/** The one of those a phone asked for by its value. */
export const claudeModelChoice = (value: string) => (value === SONNET.value ? SONNET : OPUS);

/** What the settings say to do without asking, mirroring retry_for in
 *  aigen_limit.rs: switch to the account with room, or once every account is
 *  out, write it with the fallback agent when it's installed. */
export function autoRetry(
  stop: LimitStop,
  onLimit: string | undefined,
  fallback: string | undefined,
  installed: Record<string, boolean>,
  agentLabel: (cli: AICLI) => string,
): AIRetry | null {
  if (stop.agent) return null;
  if (stop.offer) {
    return onLimit === "switch" ? { account: stop.offer.account, by: stop.offer.label } : null;
  }
  if (stop.kind === "model" || !fallback || fallback === "claude" || !installed[fallback]) return null;
  return { cli: fallback as AICLI, model: "", by: agentLabel(fallback as AICLI) };
}

/** Who wrote a result after its first run stopped, and why. */
export interface AIRetryNote {
  by: string;
  // Another account wrote it ("Written on Personal"), not another agent or
  // model ("Written with Codex").
  onAccount: boolean;
  stop: LimitStop;
}

/** "Main login is back in 1h 12m", or the headline when the reset is unknown. */
export function retryNoteReason(note: AIRetryNote, now: number): string {
  const reset = limitStopReset(note.stop, now);
  if (note.stop.kind === "hold" || !reset) return limitStopHeadline(note.stop);
  return `${note.stop.accountLabel} is back ${reset.replace(/^resets /, "")}`;
}
