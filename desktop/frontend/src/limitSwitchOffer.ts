import type { LimitStop } from "./claudeLimitStop";
import type { AgentLimitsMap } from "./hooks/useAgentLimits";
import { accountMeters } from "./sidebarUsage";

// Claude Code's line for a turn its account's plan refused: "You've hit your
// weekly limit · resets 5am", "Claude AI usage limit reached", "5-hour limit
// reached ∙ resets 3am". A server throttle ("Rate limit reached") isn't one.
const PLAN_LIMIT =
  /\bhit your\b[^\n]*\blimit\b|\busage limit\b|\b(?:5-hour|weekly|session|opus|sonnet|haiku|fable) limit reached\b/i;

export function isPlanLimitText(text: string): boolean {
  return PLAN_LIMIT.test(text);
}

export interface AccountOffer {
  account: string;
  label: string;
}

interface OfferInput {
  // What the Mac filed for the tab, while account switching is on.
  stop: LimitStop | null;
  // Every account, the main login first.
  ids: string[];
  // The account the tab runs as; undefined until known.
  current: string | undefined;
  signedIn: (id: string) => boolean;
  label: (id: string) => string;
  limits: AgentLimitsMap;
  now: number;
}

/** The account a Claude tab stopped at its plan's limit can carry on with. With
 *  switching on, the Mac's pick, or none where it offers none. Otherwise the
 *  signed-in account with the most room, one with no readings yet after those
 *  that have them, never one at a limit. */
export function limitSwitchOffer({ stop, ids, current, signedIn, label, limits, now }: OfferInput): AccountOffer | null {
  if (stop) {
    return stop.kind === "limit" && stop.offer ? { account: stop.offer.account, label: stop.offer.label } : null;
  }
  if (current === undefined) return null;
  let best: { id: string; worst: number } | undefined;
  let unread: string | undefined;
  for (const id of ids) {
    if (id === current || !signedIn(id)) continue;
    const meters = accountMeters(limits, id, now);
    if (meters.length === 0) {
      unread ??= id;
      continue;
    }
    const worst = Math.max(...meters.map((m) => m.percent));
    if (worst < 100 && (!best || worst < best.worst)) best = { id, worst };
  }
  const id = best?.id ?? unread;
  return id ? { account: id, label: label(id) } : null;
}
