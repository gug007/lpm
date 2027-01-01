import { likeness } from "@/components/search/likeness";
import { SITE_PAGES, type SitePage } from "./site-pages";

// How alike two addresses have to be before one is offered for the other.
const ENOUGH = 0.7;
const SAME_WORD = 0.75;
const SAME_PLACE_BONUS = 0.1;
const FILLER = new Set(["a", "and", "for", "from", "in", "of", "on", "the", "to", "with", "your"]);
// Words that say nothing about which page is meant.
const COMMON = new Set("app apps best can does guide how lpm new page use using why".split(" "));
const MOST_MATCHES = 3;

const wordsOf = (text: string): string[] =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word && !FILLER.has(word));

// The share of words two names have in common, a typo or a plural aside.
function sharedWords(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const shared = a.filter((word) => b.some((other) => likeness(word, other) >= SAME_WORD));
  return (2 * Math.min(shared.length, b.length)) / (a.length + b.length);
}

function normalize(path: string): string {
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {}
  return decoded
    .toLowerCase()
    .replace(/\.(html?|mdx?|php)$/, "")
    .replace(/\/+/g, "/")
    .replace(/[^a-z0-9]+$/, "");
}

const parentOf = (path: string): string => path.slice(0, path.lastIndexOf("/"));
const nameOf = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

// The page a mistyped or moved address most likely meant: the one whose name
// reads most like it.
function bestPage(wanted: string): SitePage | null {
  const name = nameOf(wanted);
  const words = wordsOf(name);

  let best: SitePage | null = null;
  let bestScore = 0;
  for (const page of SITE_PAGES) {
    const pageName = nameOf(page.href);
    const alike = Math.max(
      likeness(name, pageName),
      sharedWords(words, wordsOf(pageName)),
      sharedWords(words, wordsOf(page.title)),
    );
    const score =
      alike + (parentOf(page.href) === parentOf(wanted) ? SAME_PLACE_BONUS : 0);
    if (score >= ENOUGH && score > bestScore) {
      best = page;
      bestScore = score;
    }
  }
  return best;
}

type PageMatches = { about: string; pages: SitePage[] };

// The pages whose titles have a word of the address, those that say the most of
// it in the fewest words first.
function pagesSharingAWord(wanted: string): PageMatches | null {
  const words = wordsOf(nameOf(wanted)).filter((word) => word.length > 2 && !COMMON.has(word));
  const found = SITE_PAGES.map((page) => {
    const title = wordsOf(page.title);
    const alike = words.map((word) => Math.max(...title.map((other) => likeness(word, other))));
    const shared = words.filter((_, i) => alike[i] >= SAME_WORD);
    const total = alike.reduce((sum, each) => (each >= SAME_WORD ? sum + each : sum), 0);
    return { page, shared, score: total / (words.length + title.length) };
  }).filter(({ shared }) => shared.length > 0);
  if (found.length === 0) return null;
  found.sort((a, b) => b.shared.length - a.shared.length || b.score - a.score);
  return {
    about: found[0].shared.join(" "),
    pages: found.slice(0, MOST_MATCHES).map(({ page }) => page),
  };
}

function pageAbove(wanted: string): SitePage | undefined {
  for (let above = parentOf(wanted); above; above = parentOf(above)) {
    const page = SITE_PAGES.find(({ href }) => href === above);
    if (page) return page;
  }
}

export type Suggestions = { page?: SitePage; matches?: PageMatches };

// What to offer for an address that isn't there: the page it was most likely
// for, or the ones about the same thing, or the nearest real page above it.
export function suggestPages(path: string): Suggestions {
  const wanted = normalize(path);
  if (!nameOf(wanted)) return {};
  const best = bestPage(wanted);
  if (best) return { page: best };
  const matches = pagesSharingAWord(wanted);
  if (matches) return { matches };
  return { page: pageAbove(wanted) };
}
