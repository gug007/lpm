"use client";

import { useEffect, useMemo } from "react";
import { queryWords } from "@/components/search/query-words";
import { SearchDialog } from "@/components/search/search-dialog";
import { useSearchDialog } from "@/components/search/use-search-dialog";
import { FEATURE_COUNT } from "./feature-areas";
import { OPEN_SEARCH_EVENT, jumpToFeature } from "./feature-id";
import { SEARCH_ENTRIES, searchFeatures } from "./search-index";

const SUGGESTIONS = [
  "worktree",
  "notification",
  "SSH",
  "phone",
  "shortcuts",
  "Windows",
  "resume",
  "voice",
];

export default function FeatureSearch() {
  const { open, query, setQuery, close, leave } = useSearchDialog(OPEN_SEARCH_EVENT);
  const words = useMemo(() => queryWords(query), [query]);
  const found = useMemo(() => searchFeatures(query), [query]);
  const results = useMemo(
    () => found.map(({ id, title, areaLabel, body }) => ({ id, title, meta: areaLabel, body })),
    [found],
  );

  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    const entry = SEARCH_ENTRIES.find(({ id }) => id === hash);
    if (!entry) return;
    const frame = requestAnimationFrame(() => jumpToFeature(entry.id, entry.areaId, false));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!open) return null;

  return (
    <SearchDialog
      label="Search features"
      placeholder={`Search ${FEATURE_COUNT} features`}
      noun="features"
      enterHint="to jump there"
      suggestions={SUGGESTIONS}
      query={query}
      words={words}
      results={results}
      onQuery={setQuery}
      onPick={(index) => {
        const entry = found[index];
        leave();
        history.replaceState(null, "", `#${entry.id}`);
        jumpToFeature(entry.id, entry.areaId, true);
      }}
      onClose={close}
    />
  );
}
