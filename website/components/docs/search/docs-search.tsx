"use client";

import { useMemo } from "react";
import { correctionLead } from "@/components/search/correct-words";
import { SearchDialog } from "@/components/search/search-dialog";
import { useSearchDialog } from "@/components/search/use-search-dialog";
import { OPEN_DOCS_SEARCH_EVENT } from "./open-docs-search";
import { docsResults, searchWords, wordsToFind } from "./search-docs";
import { useDocsIndex } from "./use-docs-index";
import { useOpenEntry } from "./use-open-entry";

const SUGGESTIONS = [
  "port",
  ".env",
  "worktree",
  "profile",
  "notifications",
  "phone",
  "SSH",
  "limits",
];

// The docs' search box, one per page; DocsSearchButton opens it. With `onClose`
// it opens at once and is taken away when it closes.
export function DocsSearch({ onClose }: { onClose?: () => void }) {
  const { open, query, setQuery, close, leave } = useSearchDialog(
    OPEN_DOCS_SEARCH_EVENT,
    onClose,
  );
  const openEntry = useOpenEntry(leave);
  const { entries, failed, retry } = useDocsIndex(open);
  const { words, correction } = useMemo(
    () => (entries ? wordsToFind(entries, query) : { words: searchWords(query) }),
    [entries, query],
  );
  const results = useMemo(() => (entries ? docsResults(entries, words) : []), [entries, words]);

  if (!open) return null;

  return (
    <SearchDialog
      label="Search the docs"
      placeholder="Search docs, guides and lessons"
      noun="results"
      enterHint="to open"
      suggestions={SUGGESTIONS}
      query={query}
      words={words}
      results={results}
      lead={correction && correctionLead(correction)}
      notice={
        failed
          ? { text: "Search didn't load. Check your connection and try again.", retry }
          : entries
            ? undefined
            : { text: "Searching…" }
      }
      onQuery={setQuery}
      onPick={(index, newTab) => openEntry(results[index].id, newTab)}
      onClose={close}
    />
  );
}
