import { preprocessForTTS } from "./textProcessor";
import { speechBlocks } from "./markdownToSpeech";

// What the voice reads, and where in it each part starts: a paragraph, a
// heading, or a whole list or table, which "Next paragraph" goes on to.
export interface SpokenText {
  text: string;
  parts: number[];
}

const LIST_MARKER = /^\s*(?:[-*+]|\d+[.)])\s/;
const HEADING = /^\s*#{1,6}\s/;
const TABLE = /^\s*\|/;

type Kind = "text" | "heading" | "list" | "table";

function kindOf(raw: string, last: Kind | null, gap: boolean): Kind {
  if (LIST_MARKER.test(raw)) return "list";
  if (HEADING.test(raw)) return "heading";
  if (TABLE.test(raw)) return "table";
  // The rest of an item: its wrapped line, or a paragraph set under it.
  return last === "list" && (!gap || /^\s/.test(raw)) ? "list" : "text";
}

/** An answer's Markdown as the voice reads it, without its code blocks and notation. */
export function markdownParts(markdown: string): SpokenText {
  const lines = markdown.split("\n");
  const spoken: SpokenText = { text: "", parts: [] };
  let last: Kind | null = null;
  let line = 0;
  for (const block of speechBlocks(markdown)) {
    const raw = lines[block.line - 1];
    const gap = block.line > line + 1;
    const kind = kindOf(raw, last, gap);
    const starts = kind !== last || kind === "heading" || (gap && kind !== "list");
    const wraps = !starts && !gap && kind !== "table" && !LIST_MARKER.test(raw);
    if (spoken.text) spoken.text += wraps ? " " : "\n";
    if (starts) spoken.parts.push(spoken.text.length);
    spoken.text += block.text;
    last = kind;
    line = block.line;
  }
  return spoken;
}

/** Plain text, such as a selection: its parts are set apart by empty lines. */
export function plainParts(raw: string): SpokenText {
  const spoken: SpokenText = { text: "", parts: [] };
  for (const piece of raw.split(/\n[^\S\n]*\n/)) {
    const text = preprocessForTTS(piece);
    if (!text) continue;
    if (spoken.text) spoken.text += "\n";
    spoken.parts.push(spoken.text.length);
    spoken.text += text;
  }
  return spoken;
}

/** The part after the one being heard, or null in the last one. */
export const nextPart = (parts: readonly number[], at: number | null): number | null =>
  parts.find((start) => start > (at ?? 0)) ?? null;
