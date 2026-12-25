import { useCallback, useRef, useState } from "react";
import { pairingError } from "./pairingError";

// One place's tries to pair: whether one is running, and why the last one
// failed. A try that was dropped finishes quietly, so its answer never shows up
// as a newer one's.
export function usePairTry(refresh: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  // Resolves to the new peer's slug, or null when it didn't pair.
  const run = useCallback(
    async (attempt: () => Promise<{ slug?: string } | null>): Promise<string | null> => {
      const mine = ++latest.current;
      setBusy(true);
      setError(null);
      try {
        const res = await attempt();
        await refresh();
        return res?.slug ?? "";
      } catch (err) {
        if (latest.current === mine) setError(pairingError(String(err)));
        return null;
      } finally {
        if (latest.current === mine) setBusy(false);
      }
    },
    [refresh],
  );

  const clear = useCallback(() => setError(null), []);

  const drop = useCallback(() => {
    latest.current++;
    setBusy(false);
    setError(null);
  }, []);

  return { busy, error, run, fail: setError, clear, drop };
}
