import { useEffect, useRef, useState } from "react";

export interface ReplacedMessage {
  /** The message the AI's took the place of; null once that one is edited. */
  mine: string | null;
  /** The AI's message is about to go in the box. */
  replace: (ai: string) => void;
}

/** Keeps the message in the Commit dialog that the AI writes over, to put it
 *  back. A message the AI wrote itself, left as it was, isn't worth keeping:
 *  the typed one before it still is. */
export function useReplacedMessage(open: boolean, projectPath: string, message: string): ReplacedMessage {
  const [swap, setSwap] = useState<{ mine: string; ai: string } | null>(null);
  const latest = useRef(message);
  latest.current = message;

  useEffect(() => {
    if (open) setSwap(null);
  }, [open, projectPath]);

  const replace = (ai: string) => {
    const before = latest.current;
    setSwap((prev) => ({ mine: prev?.ai === before ? prev.mine : before, ai }));
  };

  const mine = swap && swap.ai === message && swap.mine !== swap.ai && swap.mine.trim() ? swap.mine : null;
  return { mine, replace };
}
