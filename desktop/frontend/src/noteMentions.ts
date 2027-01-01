import { plainText } from "./conversation/plainText";
import type { MentionItem } from "./mentions";

export interface MentionNote {
  id: string;
  chatTitle: string;
  ts: number;
  text: string;
}

/** The line over a note in a prompt (composerChips.ts reads it back). */
export const NOTE_HEADING = "Project note";

// As many as fit under the files without pushing them out of sight.
const MAX_FOUND = 5;
const LABEL_CHARS = 120;

const startOf = (text: string) => plainText(text).slice(0, LABEL_CHARS) || text.trim().slice(0, LABEL_CHARS);

export function noteMentionItem(note: MentionNote): MentionItem {
  return { kind: "note", label: startOf(note.text), insert: note.id, detail: note.chatTitle, body: note.text };
}

/** The notes with every word of `frag`, newest first, each once. */
export function notesWith(frag: string, notes: MentionNote[], deleted: ReadonlySet<string>): MentionNote[] {
  const words = frag.toLowerCase().split(/\s+/).filter(Boolean);
  const byId = new Map(notes.map((note) => [note.id, note]));
  return [...byId.values()]
    .filter((note) => !deleted.has(note.id) && words.every((word) => note.text.toLowerCase().includes(word)))
    .sort((a, b) => b.ts - a.ts)
    .slice(0, MAX_FOUND);
}

// With its "…", what a chip shows whole (composerEditor's fileChipLabel).
const CHIP_CHARS = 22;

/** A note's first words, for its chip. */
export function noteName(text: string): string {
  const line = startOf(text.split("\n").find((l) => l.trim()) ?? "");
  return line.length <= CHIP_CHARS ? line : `${line.slice(0, CHIP_CHARS).replace(/\s+\S*$/, "")}…`;
}
