import { mergeRanges, titleParts, type Range } from "../../palette/match";

const WORD = /\s*(?:["“”]([^"“”]*)(?:["“”]|$)|(\S+))/gy;

const fold = (text: string) => text.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());

// The words of a search, a quoted phrase as one of them, as the history query
// takes them (message_history_search.rs).
export function searchTerms(search: string): string[] {
  return [...search.matchAll(WORD)].map(([, phrase, word]) => (word ?? phrase).trim()).filter(Boolean);
}

// Every place one of the words is found, telling capitals apart only outside
// A–Z (SQLite's LIKE).
export function termRanges(text: string, term: string): Range[] {
  const wanted = fold(term);
  const folded = fold(text);
  const found: Range[] = [];
  for (let at = folded.indexOf(wanted); at !== -1; at = folded.indexOf(wanted, at + wanted.length)) {
    found.push([at, at + wanted.length]);
  }
  return found;
}

export const searchRanges = (text: string, search: string): Range[] =>
  mergeRanges(searchTerms(search).flatMap((term) => termRanges(text, term)));

export const searchParts = (text: string, search: string) => titleParts(text, searchRanges(text, search));

// Whether each word is in one of the fields, as the history query asks.
export function matchesSearch(search: string, ...fields: string[]): boolean {
  return searchTerms(search).every((term) => fields.some((field) => fold(field).includes(fold(term))));
}
