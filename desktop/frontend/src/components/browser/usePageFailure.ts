import { useCallback, useEffect, useState } from "react";
import { EventsOn } from "../../../bridge/runtime";
import type { PageFailure } from "./pageFailure";

/** Why the tab's last load ended without a page, until it loads something else,
 *  and a way to call that over. */
export function usePageFailure(
  id: string,
  counts: (failure: PageFailure) => boolean,
): [PageFailure | null, () => void] {
  const [failure, setFailure] = useState<PageFailure | null>(null);
  const clear = useCallback(() => setFailure(null), []);

  useEffect(() => {
    const stops = [
      EventsOn("browser-failed", (p?: PageFailure & { id: string }) => {
        if (p?.id === id && counts(p)) setFailure({ url: p.url, reason: p.reason, message: p.message });
      }),
      EventsOn("browser-loading", (p?: { id: string; phase: string }) => {
        if (p?.id === id && p.phase !== "done") clear();
      }),
    ];
    return () => stops.forEach((stop) => stop());
  }, [id, counts, clear]);

  return [failure, clear];
}
