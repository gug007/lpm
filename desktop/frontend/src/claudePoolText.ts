import { resetText } from "./components/stats/limitsFormat";
import { useAccountsStore } from "./store/accounts";
import type { ClaudePool, PoolSkip } from "./store/claudePool";
import type { ClaudeAccount } from "./types";

export const MAIN_LOGIN = "default";
// What the main login goes by until the user names it.
export const MAIN_LOGIN_NAME = "Main login";
// A project that sets no account of its own.
export const SAME_AS_SETTINGS = "Same as Settings";

export function accountLabel(
  id: string,
  pool?: ClaudePool | null,
  accounts: ClaudeAccount[] = useAccountsStore.getState().accounts,
): string {
  if (id === MAIN_LOGIN) return pool?.mainLabel || MAIN_LOGIN_NAME;
  const account = accounts.find((a) => a.id === id);
  if (account) return account.label;
  return pool?.accounts.find((a) => a.id === id)?.email || "Removed account";
}

/** An account by name within a sentence, where the unnamed main login is
 *  "your main login". */
export function yourAccount(name: string): string {
  return name === MAIN_LOGIN_NAME ? "your main login" : name;
}

/** An account on a card of its own. The main login goes by its name, or while it
 *  has none by the tool's, unless other accounts are listed beside it. */
export function cardTitle(
  tool: string,
  id: string,
  mainLabel: string | undefined,
  accounts: ClaudeAccount[],
): string {
  if (id === MAIN_LOGIN) return mainLabel || (accounts.length > 0 ? MAIN_LOGIN_NAME : tool);
  return accounts.find((a) => a.id === id)?.label || id;
}

export function windowName(window: "fiveHour" | "weekly" | null): string {
  if (window === "fiveHour") return "5-hour limit";
  if (window === "weekly") return "weekly limit";
  return "usage limit";
}

export function withReset(text: string, resetsAt: number, now: number): string {
  const reset = resetText(resetsAt, now);
  return reset ? `${text}, ${reset}` : text;
}

/** Why an account was passed over, as one sentence without a full stop. */
export function skipSentence(
  id: string,
  skip: PoolSkip,
  pool?: ClaudePool | null,
  now = Date.now(),
  accounts?: ClaudeAccount[],
): string {
  const name = accountLabel(id, pool, accounts);
  switch (skip.kind) {
    case "signedOut":
      return `${name} is signed out`;
    case "sameAccount":
      return `${name} is signed in as the same Claude account as ${accountLabel(skip.as, pool, accounts)}`;
    case "notAllowed":
      return `${name} is a team or work seat you haven't allowed`;
    case "unconfirmed":
      return `${name} isn't confirmed as yours yet`;
    case "onHold":
      return `${name} is on hold`;
    case "hit":
      return withReset(`${name} hit its ${windowName(skip.window)}`, skip.resetsAt, now);
    case "near":
      return withReset(
        `${name} is at ${Math.round(skip.percent)}% of its ${windowName(skip.window)}`,
        skip.resetsAt,
        now,
      );
  }
}

/** A short status for an account row, from why the picker skipped it. */
export function skipChip(skip: PoolSkip, now = Date.now()): { text: string; tone: "red" | "amber" | "muted" } {
  switch (skip.kind) {
    case "signedOut":
      return { text: "Signed out", tone: "muted" };
    case "sameAccount":
      return { text: "Same account", tone: "muted" };
    case "notAllowed":
      return { text: "Not allowed", tone: "muted" };
    case "unconfirmed":
      return { text: "Not confirmed", tone: "muted" };
    case "onHold":
      return { text: "On hold", tone: "red" };
    case "hit":
      return { text: withReset("Limit hit", skip.resetsAt, now), tone: "red" };
    case "near":
      return { text: withReset(`${Math.round(skip.percent)}% used`, skip.resetsAt, now), tone: "amber" };
  }
}
