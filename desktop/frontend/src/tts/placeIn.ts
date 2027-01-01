type PlaceOf = (at: number) => number | null;

/**
 * Finds a character of `from` in `to`, a later version of the same text, or null
 * where it's in words that changed. What both start and end with lines up by
 * itself; between two edits, a line does when both have it once.
 */
export function placeIn(from: string, to: string): PlaceOf {
  if (from === to) return (at) => at;
  const shorter = Math.min(from.length, to.length);
  let head = 0;
  while (head < shorter && from[head] === to[head]) head++;
  let tail = 0;
  while (tail < shorter - head && from[from.length - 1 - tail] === to[to.length - 1 - tail]) tail++;
  let lines: [Map<string, number>, Map<string, number>] | null = null;
  return (at) => {
    if (at < head) return at;
    if (at >= from.length - tail) return at + to.length - from.length;
    lines ??= [onceOnly(from), onceOnly(to)];
    const start = from.lastIndexOf("\n", at - 1) + 1;
    const line = lineAt(from, start);
    const there = lines[1].get(line);
    return lines[0].get(line) === start && there !== undefined ? there + at - start : null;
  };
}

function lineAt(text: string, start: number): string {
  const end = text.indexOf("\n", start);
  return text.slice(start, end < 0 ? text.length : end);
}

// Where each line that's in the text a single time starts.
function onceOnly(text: string): Map<string, number> {
  const starts = new Map<string, number>();
  const repeated = new Set<string>();
  for (let start = 0; start <= text.length; ) {
    const line = lineAt(text, start);
    if (starts.has(line)) repeated.add(line);
    else starts.set(line, start);
    start += line.length + 1;
  }
  repeated.forEach((line) => starts.delete(line));
  return starts;
}
