export const OPEN_DOCS_SEARCH_EVENT = "docs:open-search";

// Whether a search box on this page answered.
export function openDocsSearch(): boolean {
  return !window.dispatchEvent(new CustomEvent(OPEN_DOCS_SEARCH_EVENT, { cancelable: true }));
}
