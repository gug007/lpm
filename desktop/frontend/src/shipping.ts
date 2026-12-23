import { checksSummary } from "./prChecks";
import { fixLoopKey, fixLoopRunning } from "./store/ciFixLoop";
import type { CiFixLoop, PrMergeWatch, PullRequestInfo } from "./types";

/** Where a pull request on its way to merged stands: its checks running, an
 *  agent on a failed one, only the merge left, or in need of the user. */
export interface Shipping {
  kind: "checks" | "fixing" | "merge" | "stuck";
  title: string;
  detail: string;
}

/** What lpm knows about a checkout's shipping, as its stores hold it. */
export interface ShippingNews {
  loop?: CiFixLoop;
  /** The key of the loop's end the user took off the board. */
  dismissed?: string;
  /** The key of the loop's end that left checks running. */
  unfinished?: string;
  watch?: PrMergeWatch;
  stopped?: PrMergeWatch;
}

const roundOf = (loop: CiFixLoop) => `round ${loop.round} of ${loop.maxRounds}`;

function running(loop: CiFixLoop, merges: boolean): Shipping {
  const then = merges ? " Merges when they pass." : "";
  if (loop.state === "watching") {
    return loop.round === 0
      ? {
          kind: "checks",
          title: "Checks running",
          detail: `${loop.agent} fixes any that fail, up to ${loop.maxRounds} rounds.${then}`,
        }
      : { kind: "checks", title: `Checks running, ${roundOf(loop)}`, detail: `${loop.detail}.${then}` };
  }
  return {
    kind: "fixing",
    title: `Fixing, ${roundOf(loop)}`,
    detail: `${loop.detail.replace(/…$/, "")}.${merges ? " Merges when the checks pass." : ""}`,
  };
}

/** How `pr`, open on `branch`, is being shipped; null when nobody asked for
 *  more than its pull request, or that is over. */
export function shippingOf(pr: PullRequestInfo, branch: string, news: ShippingNews): Shipping | null {
  if (pr.state !== "OPEN") return null;
  const loop = news.loop?.branch === branch ? news.loop : undefined;
  const watch = news.watch?.number === pr.number ? news.watch : undefined;
  if (loop && fixLoopRunning(loop)) return running(loop, !!watch);
  if (watch) return { kind: "merge", title: "Merges when the checks pass", detail: "Stops if a check fails." };
  const verdict = checksSummary(pr)?.verdict;
  // Checks that pass, or run since, are past what it stopped on.
  const over = verdict === "pass" || verdict === "pending";
  const stopped = news.stopped?.number === pr.number ? news.stopped : undefined;
  if (stopped && !(over && stopped.fixPrompt)) {
    return { kind: "stuck", title: "Stuck", detail: stopped.reason ?? "" };
  }
  if (loop?.state !== "stopped") return null;
  const key = fixLoopKey(loop);
  if (key === news.dismissed || (over && !(verdict === "pending" && key === news.unfinished))) return null;
  return { kind: "stuck", title: "Stuck", detail: loop.detail };
}
