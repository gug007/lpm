import type { Terminal } from "@xterm/xterm";
import type { FindColors } from "./findColors";

// Setting a width is what makes xterm draw each match's place beside the scroll bar.
// It's the width the bar has anyway, so no column is lost to it. xterm keeps the strip
// from then on, clear while nothing is marked.
const MARKED = { width: 14 };

interface MatchDecoration {
  isDisposed: boolean;
  marker: { line: number };
  options: {
    backgroundColor?: string;
    overviewRulerOptions?: { color: string; position: "full" };
  };
}

interface DecorationInternals {
  _core?: { _decorationService?: { decorations: Iterable<MatchDecoration> } };
}

export function showFindMarks(term: Terminal): void {
  if (!term.options.scrollbar?.width) term.options.scrollbar = MARKED;
}

// The search add-on draws its marks a third as wide as the bar, and gives the
// current match none of its own, as its line has one already.
export function styleFindMarks(term: Terminal, colors: FindColors): void {
  const all = [...((term as DecorationInternals)._core?._decorationService?.decorations ?? [])];
  // xterm can keep a cleared one in its list (staleHighlights.ts), and would go on marking it.
  for (const { isDisposed, options } of all) if (isDisposed) options.overviewRulerOptions = undefined;
  const shown = all.filter((d) => !d.isDisposed);
  const current = shown.filter((d) => d.options.backgroundColor === colors.activeMatchBackground);
  const lines = new Set(current.map((d) => d.marker.line));
  for (const { marker, options } of shown) {
    if (options.backgroundColor !== colors.matchBackground) continue;
    options.overviewRulerOptions = lines.has(marker.line) ? undefined : { color: colors.matchOverviewRuler, position: "full" };
  }
  for (const { options } of current) {
    options.overviewRulerOptions = { color: colors.activeMatchColorOverviewRuler, position: "full" };
  }
}
