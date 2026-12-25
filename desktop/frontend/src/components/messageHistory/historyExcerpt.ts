import type { Range } from "../../palette/match";
import { titleParts } from "../../palette/match";
import { isImagePath, splitByImageTokens } from "../composerEditor";

// More than a row's two lines ever hold, so a long prompt isn't drawn whole.
const DRAWN = 1200;
// How much is shown ahead of the match in a row that starts near it.
export const LEAD = 70;

export type RowPiece =
  | { kind: "text"; text: string; match: boolean }
  | { kind: "image"; path: string; index: number; match: boolean }
  | { kind: "file"; path: string };

export interface RowExcerpt {
  // Words of the prompt come before what is shown.
  cut: boolean;
  pieces: RowPiece[];
}

const fold = (text: string) => text.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());

// Every place the search is found, as the history query finds it: the words as
// one phrase, telling capitals apart only outside A–Z (SQLite's LIKE).
export function phraseRanges(text: string, search: string): Range[] {
  const phrase = fold(search.trim());
  if (!phrase) return [];
  const folded = fold(text);
  const found: Range[] = [];
  for (let at = folded.indexOf(phrase); at !== -1; at = folded.indexOf(phrase, at + phrase.length)) {
    found.push([at, at + phrase.length]);
  }
  return found;
}

export const phraseParts = (text: string, search: string) => titleParts(text, phraseRanges(text, search));

interface Segment {
  start: number;
  end: number;
  // The attachment a token stands for; null for words.
  path: string | null;
}

function segmentsOf(text: string, images: Record<string, string>): Segment[] {
  let end = 0;
  return splitByImageTokens(text).map((seg) => {
    const start = end;
    end += seg.text.length;
    return { start, end, path: (seg.image !== null && images[seg.image]) || null };
  });
}

const touches = ([start, end]: Range, seg: Segment) => start < seg.end && end > seg.start;

// Where the first match the row can mark starts, -1 when there is none. A file's
// chip shows its name, not the token that matched.
function firstMatch(segments: Segment[], ranges: Range[]): number {
  for (const range of ranges) {
    const seg = segments.find((s) => touches(range, s) && (s.path === null || isImagePath(s.path)));
    if (seg) return seg.path === null ? Math.max(range[0], seg.start) : seg.start;
  }
  return -1;
}

// From a word's start, `lead` characters or less ahead of the match.
function startNear(text: string, segments: Segment[], match: number, lead: number): number {
  let start = match - lead;
  if (start <= 0) return 0;
  const gap = text.slice(start, match).search(/\s\S/);
  if (gap !== -1) start += gap + 1;
  const chip = segments.find((s) => s.path !== null && s.start < start && start < s.end);
  if (chip) return chip.end;
  return /[\uDC00-\uDFFF]/.test(text[start]) ? start + 1 : start;
}

// What a row shows of a prompt: its beginning, or with `lead` what surrounds the
// first match, on running lines so the match isn't pushed out of the row again.
export function rowExcerpt(
  text: string,
  images: Record<string, string>,
  search: string,
  lead: number | null,
): RowExcerpt {
  const ranges = phraseRanges(text, search);
  const segments = segmentsOf(text, images);
  const match = firstMatch(segments, ranges);
  const near = match !== -1 && (lead !== null || match >= DRAWN);
  const from = near ? startNear(text, segments, match, lead ?? LEAD) : 0;
  const to = from + DRAWN;
  const shown = (part: string) => (near ? part.replace(/\s+/g, " ") : part);

  const pieces: RowPiece[] = [];
  let imageNumber = 0;
  for (const seg of segments) {
    if (seg.start >= to) break;
    if (seg.path !== null) {
      const image = isImagePath(seg.path);
      if (image) imageNumber++;
      if (seg.start < from) continue;
      if (!image) pieces.push({ kind: "file", path: seg.path });
      else {
        const match = ranges.some((range) => touches(range, seg));
        pieces.push({ kind: "image", path: seg.path, index: imageNumber, match });
      }
      continue;
    }
    const start = Math.max(seg.start, from);
    const end = Math.min(seg.end, to);
    if (start >= end) continue;
    const inside = ranges
      .filter((range) => range[0] < end && range[1] > start)
      .map(([a, b]): Range => [Math.max(a, start) - start, Math.min(b, end) - start]);
    for (const part of titleParts(text.slice(start, end), inside)) {
      pieces.push({ kind: "text", text: shown(part.text), match: part.match });
    }
  }
  return { cut: from > 0, pieces };
}
