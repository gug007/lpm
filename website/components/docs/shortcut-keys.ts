// "or" separates two shortcuts that share a row, "–" the ends of a range.
export type KeyCombo = { keys: string[]; joiner: "or" | "–" | null };

const MAC_COMBO = /^([⌘⌃⌥⇧]*)(.*)$/;
// A "+" at the very end is a key of its own, as in Ctrl++.
const PLUS = /\+(?!$)/;

function keysOf(combo: string): string[] {
  if (/^[A-Z][a-z]+\+/.test(combo)) return combo.split(PLUS);
  const [, modifiers, key] = combo.match(MAC_COMBO)!;
  return [...modifiers, key].filter(Boolean);
}

export function keyCombos(keys: string): KeyCombo[] {
  return keys.split(/\s{2,}/).flatMap((shortcut, i) =>
    shortcut.split(" – ").map((combo, j) => ({
      keys: keysOf(combo.trim()),
      joiner: j > 0 ? ("–" as const) : i > 0 ? ("or" as const) : null,
    })),
  );
}

// What someone may type for a key, by its symbol or its short name.
const KEY_NAMES: Record<string, string[]> = {
  "⌘": ["cmd", "command"],
  "⌃": ["ctrl", "control"],
  "⌥": ["option", "opt", "alt"],
  "⇧": ["shift"],
  "↵": ["enter", "return"],
  "⇥": ["tab"],
  "⌫": ["backspace", "delete"],
  "↑": ["up", "arrow"],
  "↓": ["down", "arrow"],
  "←": ["left", "arrow"],
  "→": ["right", "arrow"],
  "−": ["-", "minus"],
  "-": ["minus"],
  "+": ["plus"],
  ctrl: ["control"],
  alt: ["option"],
  esc: ["escape"],
  enter: ["return"],
  pgup: ["pageup"],
  pgdn: ["pagedown"],
};

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

function searchableKeys(keys: string): string[] {
  const combos = keyCombos(keys);
  const caps = combos.flatMap((combo) => combo.keys);
  if (combos.some((combo) => combo.joiner === "–")) caps.push(...DIGITS);
  return caps
    .map((cap) => cap.toLowerCase())
    .flatMap((cap) => [cap, ...(KEY_NAMES[cap] ?? [])]);
}

const SYMBOLS = /([⌘⌃⌥⇧↵⇥⌫↑↓←→])/g;

function wordsOf(query: string): string[] {
  return query
    .toLowerCase()
    .replace(SYMBOLS, " $1 ")
    .split(/\s+/)
    .flatMap((part) => (part === "+" ? part : part.split(PLUS)))
    .map((word) => (word.length > 1 ? word.replace(/\+$/, "") : word))
    .filter(Boolean);
}

// Every word has to be in the name or the description, or be one of the keys.
// A single letter only ever means a key: as text it would match nearly all.
export function matchesShortcut(
  query: string,
  shortcut: { label: string; description: string; keys: string },
): boolean {
  const words = wordsOf(query);
  if (words.length === 0) return true;
  const text = `${shortcut.label} ${shortcut.description}`.toLowerCase();
  const keys = searchableKeys(shortcut.keys);
  return words.every((word) =>
    word.length === 1
      ? keys.includes(word)
      : text.includes(word) || keys.some((key) => key.startsWith(word)),
  );
}
