import type { BrowserService } from "../../browserServices";
import { mergeRanges, queryTokens, type Range } from "../../palette/match";
import { mostUsed, type VisitedPage } from "../../visitedPages";
import { serviceAddress } from "../BrowserServiceList";
import { searchTarget, toTarget } from "../browserTarget";

export interface AddressSuggestion {
  kind: "service" | "page" | "search";
  /** What choosing it opens. */
  target: string;
  text: string;
  textMarks: Range[];
  /** A service's address, or a page's title. */
  note: string;
  noteMarks: Range[];
}

const MAX_PAGES = 6;
const SCHEME = /^https?:\/\//i;

/** An address without what every address has. */
function shortAddress(url: string): string {
  const bare = url.replace(SCHEME, "");
  const short = bare.indexOf("/") === bare.length - 1 ? bare.slice(0, -1) : bare;
  try {
    return decodeURI(short);
  } catch {
    return short;
  }
}

function marksIn(text: string, tokens: readonly string[]): Range[][] {
  const lower = text.toLowerCase();
  // Lowercasing can change a string's length, which would shift every mark.
  const markable = lower.length === text.length;
  return tokens.map((token) => {
    const at = lower.indexOf(token);
    return at === -1 ? [] : markable ? [[at, at + token.length]] : [[0, 0]];
  });
}

/** Marks of both texts, or null when a word of the query is in neither. */
function match(text: string, note: string, tokens: readonly string[]): Pick<AddressSuggestion, "textMarks" | "noteMarks"> | null {
  const inText = marksIn(text, tokens);
  const inNote = marksIn(note, tokens);
  if (tokens.some((_, i) => inText[i].length === 0 && inNote[i].length === 0)) return null;
  return { textMarks: mergeRanges(inText.flat()), noteMarks: mergeRanges(inNote.flat()) };
}

/** Whether what was typed is an address, which opens as it's written. */
export const isTypedAddress = (typed: string): boolean => toTarget(typed) !== searchTarget(typed);

/** What the address field offers for the text in it: the project's services,
 *  its pages with the most used first, and a search for the text itself. */
export function addressSuggestions(
  typed: string,
  services: readonly BrowserService[],
  pages: readonly VisitedPage[],
): AddressSuggestion[] {
  const tokens = queryTokens(typed.trim().replace(SCHEME, ""));
  if (tokens.length === 0) return [];
  const found: AddressSuggestion[] = [];
  for (const { name, port } of services) {
    const address = serviceAddress(port);
    const marks = match(name, address, tokens);
    if (marks) found.push({ kind: "service", target: address, text: name, note: address, ...marks });
  }
  const served = new Set(found.map((s) => s.note));
  const byUse = [...pages].sort(mostUsed);
  let left = MAX_PAGES;
  for (const { url, title } of byUse) {
    if (left === 0) break;
    const text = shortAddress(url);
    if (served.has(text)) continue;
    const marks = match(text, title, tokens);
    if (!marks) continue;
    found.push({ kind: "page", target: url, text, note: title, ...marks });
    left--;
  }
  const search = typed.trim();
  return [
    ...found,
    { kind: "search", target: searchTarget(search), text: `Search Google for “${search}”`, textMarks: [], note: "", noteMarks: [] },
  ];
}
