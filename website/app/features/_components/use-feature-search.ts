"use client";

import { useMemo } from "react";
import type { DocsEntry } from "@/components/docs/search/docs-entry";
import { docsResults, wordsToFind } from "@/components/docs/search/search-docs";
import { useDocsIndex } from "@/components/docs/search/use-docs-index";
import { correctionLead, correctWords } from "@/components/search/correct-words";
import { queryWords } from "@/components/search/query-words";
import type { SearchLeadText } from "@/components/search/search-lead";
import type { SearchResult } from "@/components/search/search-result-row";
import { SEARCH_ENTRIES, searchFeatures, type SearchEntry } from "./search-index";

type Found = {
  words: string[];
  results: SearchResult[];
  lead?: SearchLeadText;
  // The features the results are, in the same order; none when they are pages.
  features: SearchEntry[];
};

const featureResults = (words: string[], features: SearchEntry[], lead?: SearchLeadText): Found => ({
  words,
  features,
  lead,
  results: features.map(({ id, title, areaLabel, body }) => ({ id, title, meta: areaLabel, body })),
});

const isInAFeature = (word: string) => SEARCH_ENTRIES.some(({ text }) => text.includes(word));

// What no feature is called: the docs' answer, or, for a typo, what the word it
// is closest to finds, here first.
function searchFurther(query: string, words: string[], entries: DocsEntry[]): Found {
  const inDocs = wordsToFind(entries, query);
  if (inDocs.correction) {
    const inFeatures = correctWords(words, SEARCH_ENTRIES, ({ text }) => text, isInAFeature);
    const features = searchFeatures(inFeatures.words);
    if (inFeatures.correction && features.length > 0) {
      return featureResults(inFeatures.words, features, correctionLead(inFeatures.correction));
    }
  }
  return {
    words: inDocs.words,
    features: [],
    lead: inDocs.correction
      ? correctionLead(inDocs.correction)
      : { text: `No features for “${query.trim()}”. From the docs and guides:` },
    results: docsResults(entries, inDocs.words),
  };
}

// The features a query names, or, when it names none, the docs and guides that
// answer it. Their index loads only then.
export function useFeatureSearch(query: string) {
  const own = useMemo(() => {
    const words = queryWords(query);
    return featureResults(words, searchFeatures(words));
  }, [query]);
  const further = own.words.length > 0 && own.results.length === 0;
  const { entries, failed } = useDocsIndex(further);
  const docs = useMemo(() => entries?.filter(({ kind }) => kind !== "feature"), [entries]);
  const found = useMemo(
    () => (further && docs ? searchFurther(query, own.words, docs) : own),
    [further, docs, query, own],
  );
  return { ...found, searching: further && !docs && !failed };
}
