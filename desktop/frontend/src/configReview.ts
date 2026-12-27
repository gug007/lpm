import YAML from "yaml";

function parse(text: string): unknown {
  try {
    return YAML.parse(text);
  } catch {
    return undefined;
  }
}

// The keys every project's config starts with, which a generated one keeps.
const IDENTITY_KEYS = new Set(["name", "root"]);

// Whether `config` holds anything of the user's that a generated config would
// replace: more than the project's identity, or text that isn't YAML at all.
export function holdsConfig(config: string): boolean {
  const parsed = parse(config);
  if (parsed === undefined) return config.trim() !== "";
  if (!parsed || typeof parsed !== "object") return false;
  return Object.keys(parsed).some((key) => !IDENTITY_KEYS.has(key));
}

function splitLines(text: string): string[] {
  if (text === "") return [];
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

// Past this many line pairs the count stops being worth the wait.
const MAX_CELLS = 4_000_000;

function commonLines(a: string[], b: string[]): number {
  if (a.length * b.length > MAX_CELLS) return 0;
  let prev = new Uint32Array(b.length + 1);
  let row = new Uint32Array(b.length + 1);
  for (const line of a) {
    for (let j = 1; j <= b.length; j++) {
      row[j] = line === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], row[j - 1]);
    }
    [prev, row] = [row, prev];
  }
  return prev[b.length];
}

// Lines added and removed going from `before` to `after`, by their longest
// common run of lines.
export function lineDiffStats(before: string, after: string): { added: number; removed: number } {
  const a = splitLines(before);
  const b = splitLines(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const x = a.slice(start, endA);
  const y = b.slice(start, endB);
  const common = commonLines(x, y);
  return { added: y.length - common, removed: x.length - common };
}
