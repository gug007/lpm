import { FIND_RESULT_LIMIT } from "../components/terminal/terminalFind";

// Every open find's matches, drawn with the CSS Custom Highlight API so the
// conversation's own markup stays as it is. Where the webview lacks it, find
// still moves from match to match.
const owners = new Map<symbol, { ranges: Range[]; current: Range | null }>();
let marks: { all: Highlight; current: Highlight } | null = null;

export const canHighlight = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

export function setFindHighlights(owner: symbol, ranges: Range[], current: Range | null): void {
  if (ranges.length === 0) owners.delete(owner);
  else owners.set(owner, { ranges, current });
  if (!canHighlight()) return;
  const found = [...owners.values()];
  marks ??= { all: new Highlight(), current: new Highlight() };
  refill(marks.all, "conversation-find", found.flatMap((f) => f.ranges.filter((r) => r !== f.current)));
  refill(marks.current, "conversation-find-current", found.flatMap((f) => (f.current ? [f.current] : [])));
}

// The same Highlight, emptied and filled again: WebKit repaints the ranges a
// highlight loses, but not those of one swapped out, so they stayed painted.
function refill(highlight: Highlight, name: string, ranges: Range[]): void {
  highlight.clear();
  for (const range of ranges) highlight.add(range);
  if (CSS.highlights.get(name) !== highlight) CSS.highlights.set(name, highlight);
}

// Where `needle` (lower case) shows in `root`'s text, leaving out what's marked
// `data-find-skip`.
export function matchRanges(root: HTMLElement, needle: string): Range[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (node) =>
      node.nodeType === Node.TEXT_NODE
        ? NodeFilter.FILTER_ACCEPT
        : (node as Element).hasAttribute("data-find-skip")
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_SKIP,
  });
  const ranges: Range[] = [];
  for (let node = walker.nextNode(); node && ranges.length < FIND_RESULT_LIMIT; node = walker.nextNode()) {
    const text = (node.nodeValue ?? "").toLowerCase();
    const length = node.nodeValue?.length ?? 0;
    for (let at = text.indexOf(needle); at !== -1 && ranges.length < FIND_RESULT_LIMIT; at = text.indexOf(needle, at + needle.length)) {
      if (at + needle.length > length) break;
      const range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + needle.length);
      ranges.push(range);
    }
  }
  return ranges;
}
