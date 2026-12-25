import { needsAllowing } from "./claudeOrgAccount";
import type { ClaudePool, ConsentRequest, PoolPatch } from "./store/claudePool";

const signedIn = (pool: ClaudePool, id: string) => !!pool.accounts.find((a) => a.id === id)?.signedIn;

/** Signed-in accounts among `ids` that can't take turns yet: not confirmed as
 *  the person's own, or an organization's that isn't allowed. */
export function accountsToAsk(pool: ClaudePool, ids: string[]): string[] {
  return ids.filter(
    (id) =>
      signedIn(pool, id) && (!pool.accounts.find((a) => a.id === id)?.confirmed || needsAllowing(pool, id)),
  );
}

/** The change that allows the organizations' accounts among `ids`. */
export function allowing(pool: ClaudePool, ids: string[]): PoolPatch {
  const added = ids.filter((id) => needsAllowing(pool, id));
  return added.length > 0 ? { allowed: [...pool.allowed, ...added] } : {};
}

/** The accounts the question lists: every signed-in one when switching is
 *  turned on, in the order they'd take turns, else the ones it is about. */
export function consentMembers({ patch, members }: ConsentRequest, pool: ClaudePool): string[] {
  const ids = patch.enabled
    ? [...pool.main, ...pool.accounts.map((a) => a.id)]
    : (members ?? patch.main ?? pool.main);
  return [...new Set(ids)].filter((id) => signedIn(pool, id));
}

// A signed-out account can't be asked about, so it keeps its place in the
// turns unless the ticked ones need it.
function turnsOf(pool: ClaudePool, ticked: string[]): string[] {
  const signedOut = pool.main.filter((id) => !signedIn(pool, id));
  const kept = signedOut.slice(0, Math.max(0, pool.maxMembers - ticked.length));
  return [...new Set([...pool.main, ...ticked])].filter((id) => ticked.includes(id) || kept.includes(id));
}

/** The change `ticked` answers the question with. Turning switching on, they
 *  are also the accounts that take turns. */
export function consentChange({ patch }: ConsentRequest, pool: ClaudePool, ticked: string[]): PoolPatch {
  const change = { ...patch, consent: true, confirm: ticked };
  return patch.enabled ? { ...change, ...allowing(pool, ticked), main: turnsOf(pool, ticked) } : change;
}

/** Projects with a list of their own that switching would start before every
 *  account on it is ticked, and those accounts. */
export function listsWaiting(pool: ClaudePool, ticked: string[]): { projects: string[]; accounts: string[] } {
  const waiting = pool.pools.flatMap((view) => {
    const accounts = accountsToAsk(pool, view.members).filter((id) => !ticked.includes(id));
    return view.project && accounts.length > 0 ? [{ project: view.project, accounts }] : [];
  });
  return {
    projects: waiting.map((w) => w.project),
    accounts: [...new Set(waiting.flatMap((w) => w.accounts))],
  };
}
