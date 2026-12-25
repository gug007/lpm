import { useEffect, useRef } from "react";
import { poolQuestions, questionsOutdated, type PoolQuestion } from "../claudePoolQuestion";
import type { ClaudePool } from "../store/claudePool";
import { useNow } from "./useNow";

/** A machine's questions about moving new sessions, with the time they are told
 *  by. While one is on screen it ticks as the usage meter does; once a limit
 *  behind one resets, the question goes and the pool is read again, which asks
 *  anew if a move still makes sense. */
export function usePoolQuestions(
  pool: ClaudePool,
  dismissed: Record<string, string>,
  seen: boolean,
  refresh: () => void,
): { questions: PoolQuestion[]; now: number } {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  const asking = seen && poolQuestions(pool, dismissed, 0).length > 0;
  const now = useNow(asking, 30_000);
  const outdated = asking && questionsOutdated(pool, dismissed, now);
  useEffect(() => {
    if (outdated) latest.current();
  }, [outdated, now]);
  return { questions: poolQuestions(pool, dismissed, now), now };
}
