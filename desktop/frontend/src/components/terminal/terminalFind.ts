import type { SearchAddon } from "@xterm/addon-search";
import type { Terminal } from "@xterm/xterm";
import { findColors } from "./findColors";
import { showFindMarks, styleFindMarks } from "./findMarks";
import { dropStaleHighlights } from "./staleHighlights";

// The search add-on's default highlight limit; it stops counting there too.
export const FIND_RESULT_LIMIT = 1000;

export type FindDirection = "next" | "prev";

export interface FindOptions {
  caseSensitive: boolean;
  regex: boolean;
}

export interface FindResults {
  index: number;
  count: number;
  /** There are more than were counted. */
  capped?: boolean;
}

export type FindOutcome = "found" | "none" | "invalid";

const lastOptions = new WeakMap<SearchAddon, string>();

export interface FindTarget {
  term: Terminal;
  search: SearchAddon | null;
}

// Highlighting every match is what makes the add-on report how many there are.
export function runFind(
  target: FindTarget | null | undefined,
  query: string,
  direction: FindDirection,
  options: FindOptions,
): FindOutcome {
  const search = target?.search;
  if (!target || !search) return "none";
  const colors = findColors(target.term.options.theme);
  showFindMarks(target.term);
  try {
    return find(search, query, direction, options, colors);
  } finally {
    styleFindMarks(target.term, colors);
    dropStaleHighlights(target.term);
  }
}

export function clearFind(target: FindTarget | null | undefined): void {
  if (!target?.search) return;
  target.search.clearDecorations();
  styleFindMarks(target.term, findColors(target.term.options.theme));
  dropStaleHighlights(target.term);
}

function find(
  search: SearchAddon,
  query: string,
  direction: FindDirection,
  options: FindOptions,
  decorations: ReturnType<typeof findColors>,
): FindOutcome {
  // The add-on records new options before comparing them with the last ones, so
  // turning on match case alone would keep the old highlights and count. It
  // doesn't compare the colors at all.
  const optionsKey = `${options.caseSensitive}:${options.regex}:${decorations.matchBackground}`;
  if (lastOptions.has(search) && lastOptions.get(search) !== optionsKey) search.clearDecorations();
  lastOptions.set(search, optionsKey);
  const searchOptions = { ...options, decorations };
  try {
    const found =
      direction === "next"
        ? search.findNext(query, searchOptions)
        : search.findPrevious(query, searchOptions);
    return found ? "found" : "none";
  } catch {
    // An unfinished regular expression such as "a(" throws inside the add-on.
    search.clearDecorations();
    return "invalid";
  }
}

// The add-on also re-highlights by itself as new output arrives.
export function watchFindResults(
  target: FindTarget | null | undefined,
  onResults: (results: FindResults) => void,
): () => void {
  const search = target?.search;
  if (!target || !search) return () => {};
  const subscription = search.onDidChangeResults(({ resultIndex, resultCount }) => {
    styleFindMarks(target.term, findColors(target.term.options.theme));
    dropStaleHighlights(target.term);
    onResults({ index: resultIndex, count: resultCount });
  });
  return () => subscription.dispose();
}

export function findResultsLabel({ index, count, capped = count >= FIND_RESULT_LIMIT }: FindResults): string {
  if (count === 0) return "No matches";
  const total = capped ? `${count}+` : String(count);
  if (index >= 0) return `${index + 1} of ${total}`;
  return `${total} ${count === 1 ? "match" : "matches"}`;
}
