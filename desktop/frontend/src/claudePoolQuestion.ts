import { accountLabel, skipSentence } from "./claudePoolText";
import { resetDurationShort } from "./components/stats/limitsFormat";
import { poolsCovered } from "./poolsCovered";
import { pendingSuggestion, type ClaudePool, type PoolPick, type PoolView } from "./store/claudePool";
import type { ClaudeAccount } from "./types";

/** One question before new sessions move to another account, for every pool
 *  that would make the same move for the same reason. */
export interface PoolQuestion {
  id: string;
  from: string;
  to: string;
  pick: PoolPick;
  views: PoolView[];
}

interface Ask {
  view: PoolView;
  pick: PoolPick;
}

function asked(pool: ClaudePool, dismissed: Record<string, string>): Ask[] {
  return pool.pools.flatMap((view) => {
    const pick = pendingSuggestion(pool, view, dismissed);
    return pick ? [{ view, pick }] : [];
  });
}

/** A limit this pick went by has reset since, so the pick may be another now. */
function outdated({ skipped }: PoolPick, now: number): boolean {
  return skipped.some(
    ({ skip }) =>
      (skip.kind === "hit" || skip.kind === "near") && skip.resetsAt > 0 && skip.resetsAt * 1000 <= now,
  );
}

/** Whether a limit behind one of the questions has reset, so the pool needs
 *  reading again before it can ask. */
export function questionsOutdated(pool: ClaudePool, dismissed: Record<string, string>, now: number): boolean {
  return asked(pool, dismissed).some(({ pick }) => outdated(pick, now));
}

export function poolQuestions(pool: ClaudePool, dismissed: Record<string, string>, now: number): PoolQuestion[] {
  const questions = new Map<string, PoolQuestion>();
  for (const { view, pick } of asked(pool, dismissed)) {
    if (outdated(pick, now)) continue;
    const from = view.current ?? "";
    const why = pick.skipped.find((s) => s.id === from)?.skip;
    const id = [from, pick.id, pick.kind, why?.kind, why && "window" in why ? why.window : ""].join(">");
    const question = questions.get(id);
    if (question) question.views.push(view);
    else questions.set(id, { id, from, to: pick.id, pick, views: [view] });
  }
  return [...questions.values()];
}

// "Every account" is only true with none left out: one that is signed in but
// takes no turns here may well have room.
function everyAccount(views: PoolView[], pool: ClaudePool, nameOf: (project: string) => string): string {
  const limited = new Set(
    views
      .flatMap((v) => v.pick?.skipped ?? [])
      .filter(({ skip }) => skip.kind === "hit" || skip.kind === "near" || skip.kind === "sameAccount")
      .map((s) => s.id),
  );
  if (pool.accounts.every((a) => !a.signedIn || limited.has(a.id))) return "Every account";
  const [first, ...rest] = views;
  if (views.some((v) => !v.project)) return "Every account taking turns";
  return rest.length === 0 && first.project
    ? `Every account ${nameOf(first.project)} can use`
    : "Every account these projects can use";
}

export interface PoolQuestionText {
  title: string;
  body: string;
  // Every project covered, when the body only counts some of them.
  allCovered?: string;
}

export function poolQuestionText(
  { from, to, pick, views }: PoolQuestion,
  pool: ClaudePool,
  nameOf: (project: string) => string,
  now: number,
  accounts?: ClaudeAccount[],
): PoolQuestionText {
  const label = (id: string) => accountLabel(id, pool, accounts);
  const skipOf = (id: string) => pick.skipped.find((s) => s.id === id)?.skip;
  const why = skipOf(from);
  let title = why ? skipSentence(from, why, pool, now, accounts) : `${label(to)} is first in your list and has room`;
  const body: string[] = [];

  if (pick.kind === "mostRoom") {
    body.push(`${everyAccount(views, pool, nameOf)} is close to a limit; ${label(to)} has the most room.`);
  }
  if (pick.kind === "soonestReset") {
    const next = skipOf(to);
    // Without a reset to go by, a reading says only what was true when it was taken.
    const known = pick.skipped.every(({ skip }) => skip.kind !== "hit" || skip.resetsAt > 0);
    if (known && next?.kind === "hit") {
      if (why?.kind !== "hit" && why) body.push(`${title}.`);
      title = `${everyAccount(views, pool, nameOf)} is at a limit`;
      body.push(`${label(to)} resets first, in ${resetDurationShort(next.resetsAt, now)}.`);
      if (why?.kind === "hit") body.push(`${label(from)} resets in ${resetDurationShort(why.resetsAt, now)}.`);
    } else {
      body.push(`${label(to)} was at a limit too when lpm last read it.`);
    }
  }

  const only = views.length === 1 ? views[0] : null;
  body.push(`Start new Claude sessions${only?.project ? ` in ${nameOf(only.project)}` : ""} on ${label(to)}?`);
  const covered = poolsCovered(views, nameOf);
  if (!only) body.push(`This covers ${covered}.`);
  body.push("Sessions already running stay where they are.");

  const all = poolsCovered(views, nameOf, false);
  return { title, body: body.join(" "), ...(!only && all !== covered && { allCovered: all }) };
}
