import { useCallback, useEffect, useState } from "react";
import { LoginCode } from "../../bridge/commands";

/** How long a key that isn't one may stand before it's called wrong, so one
 * typed by hand isn't at every letter. */
const SETTLE_MS = 600;

export interface CodeMade {
  code: string;
  /** When the next one takes its place, in ms. */
  until: number;
  /** Ask for the next one. */
  next: () => void;
}

/** The code the authenticator setup key being typed makes now, or what's wrong
 * with the key. Neither for an empty one. */
export function useCodeNow(key: string): { made: CodeMade | null; problem: string } {
  const asked = key.trim();
  const [made, setMade] = useState<{ key: string; code: string; until: number } | null>(null);
  const [problem, setProblem] = useState("");
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    setProblem("");
    if (!asked) return;
    let gone = false;
    let settle: ReturnType<typeof setTimeout> | undefined;
    LoginCode(asked).then(
      ({ code, left }) => {
        if (!gone) setMade({ key: asked, code, until: Date.now() + left * 1000 });
      },
      (err) => {
        if (gone) return;
        setMade(null);
        settle = setTimeout(() => setProblem(String(err)), SETTLE_MS);
      },
    );
    return () => {
      gone = true;
      clearTimeout(settle);
    };
  }, [asked, turn]);

  const next = useCallback(() => setTurn((n) => n + 1), []);
  return {
    made: made && made.key === asked ? { code: made.code, until: made.until, next } : null,
    problem,
  };
}
