const wordsOf = (text: string): string[] => text.toLowerCase().split(/\s+/).filter(Boolean);

// Every word typed has to start a word of the stack's own, so "go" finds Go and
// go.mod but not Django. A file name counts whole and in its parts.
export function matchesStack(query: string, search: string): boolean {
  const whole = wordsOf(search);
  const starts = whole.flatMap((word) => [word, ...word.split(/[^a-z0-9]+/), ...word.split("/")]);
  return wordsOf(query).every((word) => starts.some((start) => start.startsWith(word)));
}
