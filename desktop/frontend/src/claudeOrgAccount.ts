import type { ClaudePool, PoolAccount } from "./store/claudePool";

/** A signed-in account on no personal Pro or Max plan: its use counts against,
 *  and can be billed to, the organization that owns it. */
export function isOrgAccount(account: PoolAccount): boolean {
  return account.signedIn && account.plan !== "max" && account.plan !== "pro";
}

/** An organization's account that isn't allowed to take turns yet. */
export function needsAllowing(pool: ClaudePool, id: string): boolean {
  const account = pool.accounts.find((a) => a.id === id);
  return !!account && isOrgAccount(account) && !pool.allowed.includes(id);
}
