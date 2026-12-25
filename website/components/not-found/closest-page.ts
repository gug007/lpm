import { SITE_PAGES, type SitePage } from "./site-pages";

// How alike two addresses have to be before one is offered for the other.
const ENOUGH = 0.7;
const SAME_WORD = 0.75;
const SAME_PLACE_BONUS = 0.1;
// A name cut short, like "next" for "nextjs", as long as half of it is there.
const CUT_SHORT = 0.9;
const FILLER = new Set(["a", "and", "for", "from", "in", "of", "on", "the", "to", "with", "your"]);

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}

function likeness(a: string, b: string): number {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (short === long) return 1;
  if (short.length >= long.length / 2 && long.startsWith(short)) return CUT_SHORT;
  return 1 - editDistance(a, b) / long.length;
}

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
// reads most like it, or else the nearest real page above it.
export function closestPage(path: string): SitePage | null {
  const wanted = normalize(path);
  const name = nameOf(wanted);
  if (!name) return null;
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
  if (best) return best;

  for (let above = parentOf(wanted); above; above = parentOf(above)) {
    const page = SITE_PAGES.find(({ href }) => href === above);
    if (page) return page;
  }
  return null;
}
