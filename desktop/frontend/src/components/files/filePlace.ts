// A place in a file the way compilers, test runners and agents print one:
// `billing.ts:15` or `src/lib/billing.ts:15:9`.
export interface FilePlace {
  // What is left to find the file by.
  name: string;
  // 0 while the number is still to be typed.
  line: number;
  col: number;
}

const PLACE_RE = /^(.*?[^\s:]):(\d*)(?::(\d*))?:?$/;

export function filePlace(query: string): FilePlace | null {
  const m = PLACE_RE.exec(query.trim());
  if (!m) return null;
  return { name: m[1], line: Number(m[2]) || 0, col: Number(m[3]) || 1 };
}
