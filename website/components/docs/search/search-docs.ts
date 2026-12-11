import { escapeRegExp, queryWords } from "@/components/search/query-words";
import type { DocsEntry, DocsEntryKind } from "./docs-entry";

// Words a question is padded with, which every page has.
const FILLER = new Set(
  "a an and are at can do does for from how i in is it lpm my of on or the to what when where which with you your".split(" "),
);

// The docs answer first; a feature or a video is there when they don't.
const KIND_SCORE: Record<DocsEntryKind, number> = { docs: 6, guide: 5, lesson: 0, feature: 0 };

const IN_TITLE = 10;
const IN_PAGE_TITLE = 4;
const IN_TEXT = 2;
const PER_MENTION = 0.4;
const MENTIONS_COUNTED = 8;
const INSIDE_A_WORD = 0.5;
// "change" found in "changes" says less than in "change".
const PARTIAL = 0.6;

const EXCERPT_LEAD = 60;
const EXCERPT_LENGTH = 260;

// "notifications" should find "notification", and the other way round.
const singular = (word: string) =>
  word.length > 4 && /[^su]s$/i.test(word) ? word.slice(0, -1) : word;

export function searchWords(query: string): string[] {
  const words = queryWords(query).map((word) => word.replace(/^["'(]+|["'),.?!]+$/g, "") || word);
  const telling = words.filter((word) => !FILLER.has(word));
  return (telling.length > 0 ? telling : words).map(singular);
}

type Matcher = { word: string; start: RegExp; whole: RegExp };

const matcher = (word: string): Matcher => {
  const start = `(?<![\\p{L}\\p{N}])${escapeRegExp(word)}`;
  return {
    word,
    start: new RegExp(start, "giu"),
    whole: new RegExp(`${start}s?(?![\\p{L}\\p{N}])`, "iu"),
  };
};

const placed = (text: string, { start, whole }: Matcher, score: number) =>
  whole.test(text) ? score : text.search(start) >= 0 ? score * PARTIAL : 0;

function wordScore({ title, meta, text, kind, words = "" }: DocsEntry, matcher: Matcher): number {
  const named =
    placed(`${title} ${words}`, matcher, IN_TITLE) ||
    (kind === "docs" ? placed(meta, matcher, IN_PAGE_TITLE) : 0);
  const mentions = text.match(matcher.start)?.length ?? 0;
  if (mentions > 0) {
    const weight = IN_TEXT + PER_MENTION * Math.min(mentions, MENTIONS_COUNTED);
    return named + placed(text, matcher, weight);
  }
  if (named > 0) return named;
  return `${title} ${text}`.toLowerCase().includes(matcher.word) ? INSIDE_A_WORD : 0;
}

// Entries with every word of the query, or, when none has them all, the ones
// with the most.
export function searchDocs(entries: DocsEntry[], query: string, limit = 30): DocsEntry[] {
  const matchers = searchWords(query).map(matcher);
  if (matchers.length === 0) return [];

  const scored = entries.map((entry) => {
    const scores = matchers.map((each) => wordScore(entry, each));
    return {
      entry,
      matched: scores.filter(Boolean).length,
      score: scores.reduce((total, score) => total + score, KIND_SCORE[entry.kind]),
    };
  });
  const most = Math.max(...scored.map(({ matched }) => matched));
  if (most === 0) return [];
  return scored
    .filter(({ matched }) => matched === most)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ entry }) => entry);
}

// The part of an entry's text around the first word it was found by.
export function excerpt(text: string, words: string[]): string {
  const found = words
    .map((word) => text.search(matcher(word).start))
    .filter((index) => index >= 0);
  const at = found.length > 0 ? Math.min(...found) : 0;
  if (at <= EXCERPT_LEAD * 2) return text.slice(0, EXCERPT_LENGTH);
  const from = text.indexOf(" ", at - EXCERPT_LEAD) + 1;
  return `… ${text.slice(from, from + EXCERPT_LENGTH)}`;
}
