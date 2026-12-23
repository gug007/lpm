import type { DocsSlug } from "./docs-pages";
import { DOCS_PATH } from "./links";

// Apart from docs-pages so that a client component can link to a page without
// sending the whole table of pages to the browser.
export const docsPath = (slug: DocsSlug): string => `${DOCS_PATH}/${slug}`;
