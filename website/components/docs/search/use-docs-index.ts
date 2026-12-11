"use client";

import { useCallback, useEffect, useState } from "react";
import { DOCS_SEARCH_INDEX_PATH } from "@/lib/links";
import type { DocsEntry } from "./docs-entry";

let loading: Promise<DocsEntry[]> | null = null;

// One download per visit, however often search opens; a failed one is tried
// again the next time.
export function loadDocsIndex(): Promise<DocsEntry[]> {
  loading ??= fetch(DOCS_SEARCH_INDEX_PATH)
    .then((response) => {
      if (!response.ok) throw new Error(`docs search index: ${response.status}`);
      return response.json() as Promise<DocsEntry[]>;
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}

export function useDocsIndex(wanted: boolean) {
  const [entries, setEntries] = useState<DocsEntry[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    loadDocsIndex().then(
      (loaded) => {
        setEntries(loaded);
        setFailed(false);
      },
      () => setFailed(true),
    );
  }, []);

  useEffect(() => {
    if (wanted) load();
  }, [wanted, load]);

  const retry = useCallback(() => {
    setFailed(false);
    load();
  }, [load]);

  return { entries, failed, retry };
}
