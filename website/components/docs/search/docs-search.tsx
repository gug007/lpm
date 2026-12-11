"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { SearchDialog } from "@/components/search/search-dialog";
import { useSearchDialog } from "@/components/search/use-search-dialog";
import { OPEN_DOCS_SEARCH_EVENT } from "./open-docs-search";
import { excerpt, searchDocs, searchWords } from "./search-docs";
import { useDocsIndex } from "./use-docs-index";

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

// The docs' search box, one per page; DocsSearchButton opens it.
export function DocsSearch() {
  const router = useRouter();
  const { open, query, setQuery, close, leave } = useSearchDialog(OPEN_DOCS_SEARCH_EVENT);
  const { entries, failed, retry } = useDocsIndex(open);
  const words = useMemo(() => searchWords(query), [query]);
  const found = useMemo(() => (entries ? searchDocs(entries, query) : []), [entries, query]);
  const results = useMemo(
    () =>
      found.map(({ href, title, meta, text }) => ({
        id: href,
        title,
        meta,
        body: excerpt(text, words),
      })),
    [found, words],
  );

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
      notice={
        failed
          ? { text: "Search didn't load. Check your connection and try again.", retry }
          : entries
            ? undefined
            : { text: "Searching…" }
      }
      onQuery={setQuery}
      onPick={(index, newTab) => {
        const { href } = found[index];
        if (newTab) {
          window.open(href, "_blank", "noopener");
          return;
        }
        leave();
        router.push(href);
      }}
      onClose={close}
    />
  );
}
