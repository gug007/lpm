import { useCallback, useRef, useState } from "react";
import { PaneFinder, type Findable } from "../components/terminal/paneFinder";
import type { FindDirection, FindOptions, FindOutcome, FindResults } from "../components/terminal/terminalFind";
import type { FindRequest } from "../components/terminal/TerminalSearchBar";
import { getSettings, saveSettings } from "../store/settings";

interface PaneFindProps {
  /** The terminals a pane shows side by side: one, or every service in the All view. */
  columnsOf: (paneId: string) => Findable[];
  /** Names what a pane shows, so Find starts over once it shows something else. */
  viewOf: (paneId: string) => string;
}

// The Find bar of a project's panes, open on one of them at a time.
export function usePaneFind({ columnsOf, viewOf }: PaneFindProps) {
  const [paneId, setPaneId] = useState<string | null>(null);
  const [request, setRequest] = useState<FindRequest>({ n: 0, seed: "" });
  const [filterMode, setFilterMode] = useState(false);
  const [matchCount, setMatchCount] = useState(0);
  const current = useRef<{ view: string; finder: PaneFinder } | null>(null);

  const finderOf = useCallback(
    (id: string) => {
      const view = `${id}:${viewOf(id)}`;
      if (current.current?.view !== view) {
        current.current?.finder.clear();
        current.current = { view, finder: new PaneFinder(() => columnsOf(id)) };
      }
      return current.current.finder;
    },
    [columnsOf, viewOf],
  );

  const open = useCallback(
    (id: string) => {
      // A tab with nothing of a terminal in it, whose text couldn't be looked through.
      if (columnsOf(id).length === 0) return;
      const seed = finderOf(id).selectedText();
      setPaneId(id);
      setRequest(({ n }) => ({ n: n + 1, seed }));
      setFilterMode(getSettings().searchFilterMode ?? false);
      setMatchCount(0);
    },
    [finderOf, columnsOf],
  );

  const close = useCallback(() => {
    current.current?.finder.clear();
    current.current = null;
    setPaneId(null);
  }, []);

  const find = useCallback(
    (id: string, query: string, direction: FindDirection, options: FindOptions): FindOutcome =>
      finderOf(id).find(query, direction, options),
    [finderOf],
  );
  const watch = useCallback(
    (id: string, onResults: (results: FindResults) => void) => finderOf(id).watch(onResults),
    [finderOf],
  );
  const filter = useCallback(
    (id: string, query: string | null) => finderOf(id).filter(query, setMatchCount),
    [finderOf],
  );
  const toggleFilterMode = useCallback(() => {
    const next = !filterMode;
    setFilterMode(next);
    void saveSettings({ searchFilterMode: next });
  }, [filterMode]);

  return { paneId, request, filterMode, matchCount, open, close, find, watch, filter, toggleFilterMode };
}
