import { useEffect, useMemo, useState } from "react";
import { GitHistorySearch } from "../../../bridge/commands";
import type { GitHistoryPage, HistoryCommit } from "../../gitHistory";
import { searchResults } from "../../historySearch";

const TYPING_MS = 250;
const NOTHING: GitHistoryPage = { commits: [], hasMore: false };

/** Searches the branch's commits: the loaded ones as you type, and through Git
 *  the older ones and the names of changed files. */
export function useHistorySearch(projectPath: string, loaded: HistoryCommit[]) {
  const [typed, setTyped] = useState("");
  const query = typed.trim();
  const [answer, setAnswer] = useState({ query: "", page: NOTHING, error: "" });

  // `loaded` changes with the repo, so the search looks again too.
  useEffect(() => {
    if (!query) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void GitHistorySearch(projectPath, query).then(
        (page) => current && setAnswer({ query, page: page ?? NOTHING, error: "" }),
        (err) => current && setAnswer({ query, page: NOTHING, error: String(err) }),
      );
    }, TYPING_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [projectPath, query, loaded]);

  const answered = answer.query === query;
  const { page } = answer;
  const results = useMemo(
    () => (query ? searchResults(loaded, query, answered ? page.commits : []) : loaded),
    [loaded, query, answered, page],
  );
  return {
    typed,
    setTyped,
    query,
    results,
    searching: !!query && !answered,
    more: answered && page.hasMore,
    // Only the loaded commits were searched.
    error: answered ? answer.error : "",
  };
}
