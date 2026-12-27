import type { PaletteItem } from "./types";

export type Range = [start: number, end: number];

export interface Scored {
  item: PaletteItem;
  score: number;
  // Where the title holds the words, for the row to mark.
  ranges: Range[];
}

const WORD_BREAK = /[\s\-_/.:@·(]/;

export function queryTokens(query: string): string[] {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function wordStartAt(text: string, token: string): number {
  for (let at = text.indexOf(token); at !== -1; at = text.indexOf(token, at + 1)) {
    if (at === 0 || WORD_BREAK.test(text[at - 1])) return at;
  }
  return -1;
}

// The token's letters in order, close together and from a word's first
// letter: "dpl" in "deploy", not "web" in "keep awake on battery".
function subsequence(text: string, token: string): Range[] | null {
  if (token.length < 2) return null;
  const first = wordStartAt(text, token[0]);
  if (first === -1) return null;
  const ranges: Range[] = [[first, first + 1]];
  let from = first + 1;
  for (const ch of token.slice(1)) {
    const at = text.indexOf(ch, from);
    if (at === -1) return null;
    const last = ranges[ranges.length - 1];
    if (last[1] === at) last[1] = at + 1;
    else ranges.push([at, at + 1]);
    from = at + 1;
  }
  return from - first <= token.length * 2 ? ranges : null;
}

function titleScore(title: string, token: string, loose: boolean): { score: number; ranges: Range[] } | null {
  if (title === token) return { score: 100, ranges: [[0, token.length]] };
  if (title.startsWith(token)) return { score: 80, ranges: [[0, token.length]] };
  const word = wordStartAt(title, token);
  if (word !== -1) return { score: 60, ranges: [[word, word + token.length]] };
  const inside = title.indexOf(token);
  if (inside !== -1) return { score: 40, ranges: [[inside, inside + token.length]] };
  const letters = loose ? subsequence(title, token) : null;
  return letters ? { score: 15, ranges: letters } : null;
}

function restScore(rest: string, token: string): number {
  if (!rest) return 0;
  if (wordStartAt(rest, token) !== -1) return 25;
  return rest.includes(token) ? 18 : 0;
}

// Every word of the query has to be found, in the title or in the text that
// goes with it; a word in the title counts for more. Both lowercased already.
// `loose` also lets a word's letters stand apart in the title: "dpl" for deploy.
export function scoreText(
  title: string,
  rest: string,
  tokens: readonly string[],
  loose = true,
): { score: number; ranges: Range[] } | null {
  let score = 0;
  const ranges: Range[] = [];
  for (const token of tokens) {
    const inTitle = titleScore(title, token, loose);
    const inRest = restScore(rest, token);
    if (!inTitle && !inRest) return null;
    if (inTitle && inTitle.score >= inRest) {
      score += inTitle.score;
      ranges.push(...inTitle.ranges);
    } else score += inRest;
  }
  return { score, ranges };
}

const LEAD_BOOST = 80;
// Short enough to type, long enough that "s" still finds Settings first.
const LEAD_MIN = 3;

const hasWordFrom = (text: string, tokens: readonly string[], min = 1) =>
  tokens.some((token) => token.length >= min && wordStartAt(text.toLowerCase(), token) !== -1);

export function scoreItem(item: PaletteItem, tokens: readonly string[]): Scored | null {
  if (item.needs?.some((text) => !hasWordFrom(text, tokens))) return null;
  const title = item.title.toLowerCase();
  const rest = `${item.detail ?? ""} ${item.status ?? ""} ${item.keywords ?? ""}`.toLowerCase();
  const alias = item.alias?.toLowerCase();
  const hit =
    alias && tokens.length === 1 && tokens[0] === alias
      ? { score: 100, ranges: [] }
      : scoreText(alias ? `${title} ${alias}` : title, rest, tokens);
  if (!hit) return null;
  // Lowercasing can change a string's length, which would shift every range.
  const markable = title.length === item.title.length;
  const lead = item.leads && hasWordFrom(item.leads, tokens, LEAD_MIN) ? LEAD_BOOST : 0;
  return { item, score: hit.score + (item.boost ?? 0) + lead, ranges: markable ? mergeRanges(hit.ranges.filter(([start]) => start < title.length)) : [] };
}

export function mergeRanges(ranges: Range[]): Range[] {
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const out: Range[] = [];
  for (const [start, end] of sorted) {
    const last = out[out.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

export function rankItems(items: readonly PaletteItem[], tokens: readonly string[]): Scored[] {
  const scored: Scored[] = [];
  for (const item of items) {
    const hit = scoreItem(item, tokens);
    if (hit) scored.push(hit);
  }
  return scored.sort((a, b) => b.score - a.score || a.item.title.length - b.item.title.length);
}

export interface TitlePart {
  text: string;
  match: boolean;
}

export function titleParts(title: string, ranges: readonly Range[]): TitlePart[] {
  if (!ranges.length) return [{ text: title, match: false }];
  const parts: TitlePart[] = [];
  let from = 0;
  for (const [start, end] of ranges) {
    if (start > from) parts.push({ text: title.slice(from, start), match: false });
    parts.push({ text: title.slice(start, end), match: true });
    from = end;
  }
  if (from < title.length) parts.push({ text: title.slice(from), match: false });
  return parts;
}
