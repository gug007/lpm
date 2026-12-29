import { agentLabel, aiLimitStop, autoRetry, limitAgents, type AIRetry } from "./aiLimit";
import { otherClaudeModel } from "./limitModels";
import { limitStopDetail, limitStopHeadline, type LimitStop } from "./claudeLimitStop";
import { toast } from "./notifications/toast";
import type { ToastAction, ToastId } from "./notifications/types";
import { getSettings } from "./store/settings";

// Buttons a toast has room for when another agent's plan ran out.
const MAX_AGENT_ACTIONS = 2;

/** The ways on a toast offers for a stop: the account with room, a Claude
 *  model the limit leaves open, or once every account is out, another agent.
 *  After another agent's limit, Claude Code and the next agent. `accountsOnly`
 *  is for runs that can't change agent or model. */
export function aiLimitActions(
  stop: LimitStop,
  installed: Record<string, boolean>,
  verb: string,
  retry: (r: AIRetry) => void,
  accountsOnly = false,
): ToastAction[] {
  if (stop.offer) {
    const { account, label } = stop.offer;
    return [{ label: `${verb} on ${label}`, onClick: () => retry({ account, by: label }) }];
  }
  if (accountsOnly) return [];
  if (stop.kind === "model") {
    const other = otherClaudeModel(stop.model);
    return [{ label: `${verb} with ${other.label}`, onClick: () => retry({ model: other.value, by: `Claude ${other.label}` }) }];
  }
  const agents = limitAgents(stop, installed).slice(0, stop.agent ? MAX_AGENT_ACTIONS : 1);
  return agents.map((cli) => ({
    label: `${verb} with ${agentLabel(cli)}`,
    onClick: () => retry({ cli, model: "", by: agentLabel(cli) }),
  }));
}

/** What the settings say to try without asking after a stop, if anything. */
export function aiLimitAutoRetry(stop: LimitStop, installed: Record<string, boolean>): AIRetry | null {
  const { aiOnLimit, aiLimitFallback } = getSettings();
  return autoRetry(stop, aiOnLimit, aiLimitFallback, installed, agentLabel);
}

interface AIErrorToast {
  id?: ToastId;
  // The agents installed where the run goes.
  installed?: Record<string, boolean>;
  verb?: string;
  // Runs it again; absent where it can't be.
  retry?: (r: AIRetry) => void;
  accountsOnly?: boolean;
}

/** A failed AI run's toast: a stop says which account ran out and offers the
 *  way on; any other error shows as `message`. */
export function toastAIError(err: unknown, message: string, opts: AIErrorToast = {}): void {
  const stop = aiLimitStop(err);
  if (!stop) {
    if (opts.id === undefined) toast.error(message);
    else toast.error(message, { id: opts.id });
    return;
  }
  const [action, ...more] = opts.retry
    ? aiLimitActions(stop, opts.installed ?? {}, opts.verb ?? "Retry", opts.retry, opts.accountsOnly)
    : [];
  toast.error(limitStopHeadline(stop), {
    id: opts.id,
    description: limitStopDetail(stop, Date.now()),
    action,
    actions: more,
  });
}

interface AccountRetry {
  installed: Record<string, boolean>;
  // Runs it again on this account.
  again: (account: string) => void;
  // This run was already a retry: no second one without asking.
  retried: boolean;
}

/** For a run that can only change account: after a stop it runs again on the
 *  account with room when the settings say to switch, else the toast offers
 *  that; any other error shows as `message`. */
export function retryOnAccountOrToast(err: unknown, message: string, opts: AccountRetry): void {
  const stop = aiLimitStop(err);
  const auto = stop && !opts.retried ? aiLimitAutoRetry(stop, opts.installed) : null;
  if (auto?.account) {
    opts.again(auto.account);
    return;
  }
  toastAIError(err, message, {
    installed: opts.installed,
    accountsOnly: true,
    retry: (r) => r.account && opts.again(r.account),
  });
}
