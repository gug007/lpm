export type DocsEntryKind = "docs" | "guide" | "page" | "lesson" | "feature";

// One thing the docs search can find, as /docs/search.json serves it.
export type DocsEntry = {
  href: string;
  kind: DocsEntryKind;
  title: string;
  // The docs page a heading is on, or the kind of thing this is.
  meta: string;
  text: string;
  // Other words for it, searched but never shown.
  words?: string;
};
