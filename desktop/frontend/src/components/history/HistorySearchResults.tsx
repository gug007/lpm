import { useEffect, useRef } from "react";
import type { CommitCiStates } from "../../commitCi";
import type { GraphRow } from "../../gitGraph";
import type { HistoryCommit } from "../../gitHistory";
import { HistoryCommitRow } from "./HistoryCommitRow";

interface HistorySearchResultsProps {
  query: string;
  results: HistoryCommit[];
  searching: boolean;
  /** Why the older commits couldn't be searched. */
  error: string;
  ci: CommitCiStates;
  /** The loaded commits' rows of the graph, for their branches' colors. */
  graph: ReadonlyMap<string, GraphRow>;
  selected: string | undefined;
  onSelect: (hash: string) => void;
}

const NOTE = "px-2 py-2 text-[12px] text-[var(--text-muted)]";
const NOTHING = () => {};

/** The commits a search of the history found, without the graph between them. */
export function HistorySearchResults({
  query,
  results,
  searching,
  error,
  ci,
  graph,
  selected,
  onSelect,
}: HistorySearchResultsProps) {
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    listRef.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <div ref={listRef}>
      {results.map((commit) => (
        <HistoryCommitRow
          key={commit.hash}
          commit={commit}
          ci={ci}
          graph={graph.get(commit.hash)}
          query={query}
          lanes={0}
          hover={null}
          selected={commit.hash === selected}
          onSelect={onSelect}
          onHover={NOTHING}
        />
      ))}
      {results.length === 0 && <p className={NOTE}>{searching ? "Searching…" : `No commits match “${query}”.`}</p>}
      {error && <p className={NOTE}>Older commits couldn't be searched.</p>}
    </div>
  );
}
