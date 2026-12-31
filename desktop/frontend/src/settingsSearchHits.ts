import { mergeRanges, queryTokens, titleParts, type Range, type TitlePart } from "./palette/match";
import { matchSettings, TAB_TITLES, type SettingsSearchEntry } from "./settings-registry";

const HINT_CANDIDATES = ["sound", "port", "font", "theme"];
const MAX_HINTS = 3;

export interface SearchHit {
  entry: SettingsSearchEntry;
  // The keywords that matched when nothing the result shows did.
  keywords: string[];
}

export interface SearchGroup {
  page: string;
  hits: SearchHit[];
  // Places outside Settings, last.
  elsewhere?: boolean;
}

export function isElsewhere(entry: SettingsSearchEntry): boolean {
  return entry.kind === "view" && !!entry.elsewhere;
}

export function pageOf(entry: SettingsSearchEntry): string {
  return entry.kind === "row" ? TAB_TITLES[entry.tab] : (entry.page ?? entry.label);
}

// The keywords that found the words of the query the result doesn't show.
function keywordsOnly(entry: SettingsSearchEntry, tokens: string[]): string[] {
  const shown = [entry.label, entry.description ?? "", pageOf(entry)].join(" ").toLowerCase();
  const unseen = tokens.filter((t) => !shown.includes(t));
  if (unseen.length === 0) return [];
  return (entry.keywords ?? []).filter((k) => unseen.some((t) => k.toLowerCase().includes(t)));
}

// Ranked results under their pages, pages in the order their best result
// ranks, and what is outside Settings after them all. Reading the groups top to
// bottom gives the keyboard order.
export function groupSearchResults(results: SettingsSearchEntry[], query: string): SearchGroup[] {
  const tokens = queryTokens(query);
  const groups = new Map<string, SearchHit[]>();
  const elsewhere: SearchHit[] = [];
  for (const entry of results) {
    if (isElsewhere(entry)) {
      elsewhere.push({ entry, keywords: keywordsOnly(entry, tokens) });
      continue;
    }
    const page = pageOf(entry);
    const hits = groups.get(page) ?? [];
    hits.push({ entry, keywords: keywordsOnly(entry, tokens) });
    groups.set(page, hits);
  }
  const found: SearchGroup[] = [...groups].map(([page, hits]) => ({ page, hits }));
  if (elsewhere.length > 0) found.push({ page: "Elsewhere", hits: elsewhere, elsewhere: true });
  return found;
}

// Every place each word of the query shows in the text.
export function highlightParts(text: string, query: string): TitlePart[] {
  const tokens = queryTokens(query);
  const lower = text.toLowerCase();
  // Lowercasing can change a string's length, which would shift every range.
  if (tokens.length === 0 || lower.length !== text.length) return [{ text, match: false }];
  const found: Range[] = [];
  for (const token of tokens) {
    for (let at = lower.indexOf(token); at !== -1; at = lower.indexOf(token, at + token.length)) {
      found.push([at, at + token.length]);
    }
  }
  return titleParts(text, mergeRanges(found));
}

// Searches worth suggesting when nothing matched: ones that find something
// on the machine shown.
export function searchHints(entries: SettingsSearchEntry[]): string[] {
  return HINT_CANDIDATES.filter((hint) => matchSettings(entries, hint).length > 0).slice(0, MAX_HINTS);
}
