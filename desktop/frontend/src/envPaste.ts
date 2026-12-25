export type EnvEntry = [name: string, value: string];

export const ENV_PASTE_HINT = "Paste .env lines into KEY to add several at once.";

const ASSIGNMENT =
  /^[ \t]*(?:export[ \t]+)?([A-Za-z_][\w.-]*)[ \t]*=(?:[ \t]*"((?:\\[\s\S]|[^"\\])*)"|[ \t]*'([^']*)'|([^\r\n]*))/gm;

const ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t" };

const unescaped = (value: string) => value.replace(/\\([\s\S])/g, (all, c: string) => ESCAPES[c] ?? ('"\\$'.includes(c) ? c : all));

// A # starts a comment only after a space: #fff and a URL's #part are values.
const uncommented = (value: string) => value.replace(/\s#.*$/, "").trim();

// The variables in text copied from a .env file, in its order; a name written
// twice keeps its last value, as it does when the file is loaded.
export function parseEnvLines(text: string): EnvEntry[] {
  const found = new Map<string, string>();
  for (const [, name, double, single, bare] of text.matchAll(ASSIGNMENT)) {
    found.set(name, double !== undefined ? unescaped(double) : (single ?? uncommented(bare)));
  }
  return [...found];
}

// `entries` with the pasted ones in: a name already there takes its new value,
// and the rest land at row `at`, in its place while it's still blank.
export function withPastedEnv(entries: EnvEntry[], at: number, pasted: EnvEntry[]): EnvEntry[] {
  const left = new Map(pasted);
  const rows = entries.map((entry): EnvEntry => {
    const value = left.get(entry[0]);
    if (value === undefined) return entry;
    left.delete(entry[0]);
    return [entry[0], value];
  });
  const [name, value] = rows[at] ?? ["", ""];
  const blank = !name && !value;
  return [...rows.slice(0, blank ? at : at + 1), ...left, ...rows.slice(at + 1)];
}
