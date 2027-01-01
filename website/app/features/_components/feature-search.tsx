"use client";

import { useEffect } from "react";
import { useOpenEntry } from "@/components/docs/search/use-open-entry";
import { SearchDialog } from "@/components/search/search-dialog";
import { useSearchDialog } from "@/components/search/use-search-dialog";
import { FEATURE_COUNT } from "./feature-areas";
import { OPEN_SEARCH_EVENT, jumpToFeature } from "./feature-id";
import { SEARCH_ENTRIES } from "./search-index";
import { useFeatureSearch } from "./use-feature-search";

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
  const { words, results, lead, features, searching } = useFeatureSearch(query);
  const openEntry = useOpenEntry(leave);
  const arePages = results.length > 0 && features.length === 0;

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
      noun={arePages ? "results" : "features"}
      enterHint={arePages ? "to open" : "to jump there"}
      suggestions={SUGGESTIONS}
      query={query}
      words={words}
      results={results}
      lead={lead}
      notice={searching ? { text: "Searching…" } : undefined}
      onQuery={setQuery}
      onPick={(index, newTab) => {
        if (arePages) {
          openEntry(results[index].id, newTab);
          return;
        }
        const entry = features[index];
        leave();
        history.replaceState(null, "", `#${entry.id}`);
        jumpToFeature(entry.id, entry.areaId, true);
      }}
      onClose={close}
    />
  );
}
