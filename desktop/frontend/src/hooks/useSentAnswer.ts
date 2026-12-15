import { useCallback, useEffect, useState } from "react";

// How long a picked answer may leave the same question on screen before it's
// said not to have reached the agent.
const NO_EFFECT_MS = 2500;

/** What became of an answer sent to the question `shown` on an agent's screen:
 *  `waiting` from `markSent` until the question moves on, `stuck` once it
 *  should have and hasn't. */
export function useSentAnswer<T>(shown: T | null, same: (shown: T | null, sent: T) => boolean) {
  const [sent, setSent] = useState<T | null>(null);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    if (sent === null) return;
    if (!same(shown, sent)) {
      setSent(null);
      setStuck(false);
      return;
    }
    const timer = setTimeout(() => setStuck(true), NO_EFFECT_MS);
    return () => clearTimeout(timer);
  }, [sent, shown, same]);

  const markSent = useCallback((question: T) => {
    setStuck(false);
    setSent(question);
  }, []);

  return { markSent, waiting: sent !== null && !stuck, stuck };
}
