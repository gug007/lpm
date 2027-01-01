import type { CSSProperties } from "react";
import { TerminalSearchBar, type FindRequest } from "../terminal/TerminalSearchBar";
import type { PageFinder } from "./pageFinder";

// The bar wears the terminal's colors, which a page doesn't.
const ON_PAGE = {
  "--terminal-header": "var(--bg-secondary)",
  "--terminal-header-border": "var(--border)",
  "--terminal-header-text": "var(--text-muted)",
  "--terminal-header-hover": "var(--bg-hover)",
  "--terminal-header-active": "var(--bg-active)",
  "--terminal-tab-active": "var(--text-primary)",
} as CSSProperties;

// The terminals' find bar over a rendered page.
export function PageSearchBar({
  finder,
  request,
  onClose,
}: {
  finder: PageFinder;
  request: FindRequest;
  onClose: () => void;
}) {
  return (
    <div
      style={ON_PAGE}
      data-text-scope=""
      onKeyDown={(e) => {
        // Spent on the bar: a dialog around the page would close too.
        if (e.key === "Escape") e.stopPropagation();
      }}
    >
      <TerminalSearchBar
        label="Find in page"
        request={request}
        onFind={(query, direction, options) => finder.find(query, direction, options)}
        onWatchResults={(onResults) => finder.watch(onResults)}
        onClose={onClose}
      />
    </div>
  );
}
