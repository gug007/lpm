import { useEffect, useState } from "react";

const LATE_MS = 10_000;

/** Whether a question may still be up a while after the agent's status moved
 *  on from it: of several calls at once, one can report it ran on after another
 *  asked, and so read as the turn going on with the question still open.
 *  `asking` is whether the card found one on screen then, `onAsking` how it says so. */
export function useLateAsk(needsYou: boolean, working: boolean) {
  const [was, setWas] = useState(needsYou);
  const [endedAt, setEndedAt] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  // In the same render the question ends in, so its card never leaves for one.
  if (was !== needsYou) {
    setWas(needsYou);
    setEndedAt(was && working ? Date.now() : null);
  } else if (!working && endedAt !== null) {
    setEndedAt(null);
  }
  useEffect(() => {
    if (endedAt === null) return;
    const timer = setTimeout(() => setEndedAt(null), Math.max(0, LATE_MS - (Date.now() - endedAt)));
    return () => clearTimeout(timer);
  }, [endedAt]);
  const open = endedAt !== null && working && !needsYou;
  return { late: open, asking: open && asking, onAsking: setAsking };
}
