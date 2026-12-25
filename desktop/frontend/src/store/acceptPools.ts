import { accountLabel } from "../claudePoolText";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { toast } from "../notifications/toast";
import { poolsCovered } from "../poolsCovered";
import type { ClaudeAccount } from "../types";
import { useAppStore } from "./app";
import type { ClaudePool, PoolView } from "./claudePool";

/** "Use Personal" for every pool a question covered, one after another. One
 *  that fails doesn't stop the rest, and is named with why. `accept` moves a
 *  pool to its own pick, so one whose pick changed meanwhile counts as failed. */
export async function acceptPools(
  views: PoolView[],
  to: string,
  accept: (key: string) => Promise<ClaudePool | null>,
  // A connected machine's name and accounts.
  on?: { machine: string; accounts?: ClaudeAccount[] },
): Promise<void> {
  const failed = new Map<string, PoolView[]>();
  let pool: ClaudePool | null = null;
  for (const view of views) {
    let why = "";
    try {
      pool = await accept(view.key);
      const now = pool?.pools.find((p) => p.key === view.key)?.current;
      if (now && now !== to) why = `Its limits changed meanwhile: new sessions start on ${accountLabel(now, pool, on?.accounts)}.`;
    } catch (err) {
      why = String(err);
    }
    if (why) failed.set(why, [...(failed.get(why) ?? []), view]);
  }

  const projects = useAppStore.getState().projects;
  const name = accountLabel(to, pool, on?.accounts);
  for (const [why, stayed] of failed) {
    const which = stayed.some((v) => v.project)
      ? poolsCovered(stayed, (p) => displayNameForProjectName(p, projects), false)
      : views.length > 1
        ? "Projects without their own accounts"
        : "New Claude sessions";
    toast.error(`${which}${on ? ` on ${on.machine}` : ""} didn't switch to ${name}`, { description: why });
  }
}
