export function queryWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter(Boolean);
}

export function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A pattern for the word at the start of another, so "port" doesn't find
// "support". It needs the `u` flag.
export const wordStart = (word: string): string =>
  `(?<![\\p{L}\\p{N}])${escapeRegExp(word)}`;
