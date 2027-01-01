// A name cut short, like "next" for "nextjs", as long as half of it is there.
const CUT_SHORT = 0.9;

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

// How alike two words are, from 0 to 1 for the same word.
export function likeness(a: string, b: string): number {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (short === long) return 1;
  if (short.length >= long.length / 2 && long.startsWith(short)) return CUT_SHORT;
  return 1 - editDistance(a, b) / long.length;
}
