export const OPEN_DOCS_SEARCH_EVENT = "docs:open-search";

export function openDocsSearch() {
  window.dispatchEvent(new CustomEvent(OPEN_DOCS_SEARCH_EVENT));
}
