import { bringIntoView } from "../../conversation/bringIntoView";
import { setFindHighlights } from "../../conversation/findHighlights";
import { findMatches, findNeedle, type FindHow, type FoundMatches } from "../../conversation/findMatches";
import type { FindDirection, FindOptions, FindOutcome, FindResults } from "../terminal/terminalFind";

export interface PageSearch {
  query: string;
  options: FindOptions;
}

// How many matches are marked on the page, those around the current one.
const MARKED = 1000;

/** Find in a rendered page, for the same bar as the terminals'. The page's own
 *  markup stays as it is: the marks are highlights over it. */
export class PageFinder {
  private readonly owner = Symbol("page-find");
  private found: FoundMatches | null = null;
  private at = -1;
  // How far down the page the looking began: typing on keeps to it.
  private from: number | null = null;
  private search: PageSearch | null = null;
  private listener: ((results: FindResults) => void) | null = null;

  constructor(private readonly page: () => HTMLElement | null) {}

  /** What's being looked for now. */
  get asked(): PageSearch | null {
    return this.search;
  }

  find(query: string, direction: FindDirection, options: FindOptions): FindOutcome {
    const page = this.page();
    if (!page || !query.trim()) {
      this.clear();
      return "none";
    }
    const same = JSON.stringify(this.search) === JSON.stringify({ query, options });
    if (same && this.found?.count) {
      const { count } = this.found;
      this.at = (this.at + (direction === "next" ? 1 : -1) + count) % count;
    } else {
      this.search = { query, options };
      const found = look(page, this.search);
      if (!found) {
        this.found = null;
        this.mark();
        return "invalid";
      }
      this.from ??= page.scrollTop;
      this.found = found;
      this.at = firstFrom(this.from, found, page);
    }
    this.mark();
    this.reveal(page);
    if (same && this.at >= 0) this.from = topOf(this.found!.range(this.at), page);
    return this.at >= 0 ? "found" : "none";
  }

  /** The page was drawn anew: the marks are put on it again, and nothing moves. */
  again(): void {
    const page = this.page();
    if (!page || !this.search || !this.found) return;
    this.found = look(page, this.search);
    this.at = Math.min(Math.max(this.at, 0), (this.found?.count ?? 0) - 1);
    this.mark();
  }

  watch(onResults: (results: FindResults) => void): () => void {
    this.listener = onResults;
    return () => {
      if (this.listener === onResults) this.listener = null;
    };
  }

  clear(): void {
    this.found = null;
    this.search = null;
    this.from = null;
    this.at = -1;
    this.mark();
  }

  private mark(): void {
    const count = this.found?.count ?? 0;
    const first = Math.max(0, Math.min(this.at - MARKED / 2, count - MARKED));
    const ranges = this.found?.ranges(first, first + MARKED) ?? [];
    setFindHighlights(this.owner, ranges, ranges[this.at - first] ?? null);
    this.listener?.({ index: this.at, count, capped: false });
  }

  private reveal(page: HTMLElement): void {
    const range = this.at >= 0 ? this.found?.range(this.at) : undefined;
    if (!range) return;
    const around = range.startContainer.parentElement;
    for (let el = around; el && el !== page; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement) el.open = true;
    }
    bringIntoView(page, range);
    for (let el = around; el && el !== page; el = el.parentElement) {
      if (el.scrollWidth <= el.clientWidth) continue;
      const at = range.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      if (at.left < box.left || at.right > box.right) el.scrollLeft += at.left - box.left - box.width / 3;
    }
  }
}

function look(page: HTMLElement, { query, options }: PageSearch): FoundMatches | null {
  const { caseSensitive, regex } = options;
  if (!regex) {
    const words = caseSensitive ? query.trim().replace(/\s+/g, " ") : findNeedle(query);
    return findMatches(page, words, { matchCase: caseSensitive });
  }
  const how: FindHow = {};
  try {
    how.pattern = new RegExp(query, caseSensitive ? "gm" : "gim");
  } catch {
    return null;
  }
  return findMatches(page, "", how);
}

const topOf = (range: Range, page: HTMLElement): number =>
  range.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop;

// The first match not above `y`, by halves as they run down the page in order;
// the page's first when there is none.
function firstFrom(y: number, found: FoundMatches, page: HTMLElement): number {
  let low = 0;
  let high = found.count;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (topOf(found.range(mid), page) >= y) high = mid;
    else low = mid + 1;
  }
  if (low < found.count) return low;
  return found.count > 0 ? 0 : -1;
}
