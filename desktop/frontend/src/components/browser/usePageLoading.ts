import { useCallback, useEffect, useRef, useState } from "react";
import { EventsOn } from "../../../bridge/runtime";

/** `started`: its server hasn't answered yet. `answered`: the page is coming. */
export type PageLoading = "started" | "answered";

// A page that's quicker than this shows no sign of loading, so Reload doesn't
// flicker to Stop and back.
const SHOWS_AFTER_MS = 120;

/** Where the tab's page is in its load, or null when nothing loads, and a way
 *  to call it over at once. */
export function usePageLoading(id: string): [PageLoading | null, () => void] {
  const [loading, setLoading] = useState<PageLoading | null>(null);
  const latest = useRef<PageLoading | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const over = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    latest.current = null;
    setLoading(null);
  }, []);

  useEffect(() => {
    const stop = EventsOn("browser-loading", (p?: { id: string; phase: PageLoading | "done" }) => {
      if (p?.id !== id || !p.phase) return;
      if (p.phase === "done") return over();
      latest.current = p.phase;
      setLoading((shown) => shown && latest.current);
      timer.current ??= setTimeout(() => setLoading(latest.current), SHOWS_AFTER_MS);
    });
    return () => {
      stop();
      over();
    };
  }, [id, over]);

  return [loading, over];
}
