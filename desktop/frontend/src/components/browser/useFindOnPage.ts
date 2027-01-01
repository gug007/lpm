import { useCallback, useEffect, useRef, useState } from "react";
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
  /** Marks and counts again on a page that changed; `stay` leaves it where it's scrolled to. */
  again: (stay?: boolean) => void;
}

/** Asks a page for `query`. With `stay` it isn't scrolled to the match. */
export type AskPage = (query: string, step: number, stay: boolean) => Promise<FindResults | null>;

interface Question {
  query: string;
  step: number;
  stay: boolean;
}

/** Finding text on a page while it's `onPage`; `askPage` is null while the page
 *  can't be asked yet. */
export function useFindOnPage(askPage: AskPage | null, onPage: boolean): PageFind {
  const [request, setRequest] = useState(0);
  const [results, setResults] = useState<FindResults | null>(null);
  const query = useRef("");
  const asking = useRef(false);
  const next = useRef<Question | null>(null);
  const page = useRef(askPage);
  page.current = askPage;

  // One question at a time, so a slow page doesn't answer an older one last.
  const ask = useCallback(async (question: Question) => {
    next.current = question;
    if (asking.current) return;
    asking.current = true;
    while (next.current) {
      const now = next.current;
      next.current = null;
      const found = (await page.current?.(now.query, now.step, now.stay).catch(() => null)) ?? null;
      if (now.query === query.current) setResults(now.query ? found : null);
    }
    asking.current = false;
  }, []);

  const find = useCallback(
    (text: string, step: -1 | 0 | 1) => {
      query.current = text;
      if (!text) setResults(null);
      void ask({ query: text, step, stay: false });
    },
    [ask],
  );

  const again = useCallback(
    (stay = false) => {
      if (query.current) void ask({ query: query.current, step: 0, stay });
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

  return { request, results, open, close, find, again };
}
