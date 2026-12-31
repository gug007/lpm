import { useCallback, useEffect, useRef, useState } from "react";
import { FindInBrowser } from "../../../bridge/commands";
import { EventsOn } from "../../../bridge/runtime";
import type { FindResults } from "../terminal/terminalFind";

export interface PageFind {
  /** Bumped by every press of Find; 0 while its bar is closed. */
  request: number;
  /** Null until the page answered for what's typed. */
  results: FindResults | null;
  open: () => void;
  close: () => void;
  /** Goes to a match of `query`: the one it's on for 0, else the next or the one before. */
  find: (query: string, step: -1 | 0 | 1) => void;
}

/** Finding text on the browser tab `id`'s page, while there's a page to search. */
export function usePageFind(id: string, onPage: boolean): PageFind {
  const [request, setRequest] = useState(0);
  const [results, setResults] = useState<FindResults | null>(null);
  const query = useRef("");
  const asking = useRef(false);
  const next = useRef<{ query: string; step: number } | null>(null);

  // One question at a time, so a slow page doesn't answer an older one last.
  const ask = useCallback(
    async (question: { query: string; step: number }) => {
      next.current = question;
      if (asking.current) return;
      asking.current = true;
      while (next.current) {
        const now = next.current;
        next.current = null;
        const found = await FindInBrowser(id, now.query, now.step).catch(() => null);
        if (now.query === query.current) setResults(now.query ? found : null);
      }
      asking.current = false;
    },
    [id],
  );

  const find = useCallback(
    (text: string, step: -1 | 0 | 1) => {
      query.current = text;
      if (!text) setResults(null);
      void ask({ query: text, step });
    },
    [ask],
  );

  const open = useCallback(() => {
    if (onPage) setRequest((n) => n + 1);
  }, [onPage]);

  const close = useCallback(() => {
    setRequest(0);
    if (query.current) find("", 0);
  }, [find]);

  useEffect(() => {
    if (!onPage) close();
  }, [onPage, close]);

  // The marks go with the page that had them.
  const isOpen = request > 0;
  useEffect(() => {
    if (!isOpen) return;
    const again = (p?: { id: string; phase?: string }) => {
      if (p?.id !== id || !query.current || (p.phase && p.phase !== "done")) return;
      void ask({ query: query.current, step: 0 });
    };
    const stops = [EventsOn("browser-loading", again), EventsOn("browser-url-changed", again)];
    return () => stops.forEach((stop) => stop());
  }, [id, isOpen, ask]);

  return { request, results, open, close, find };
}
