import { mergeRanges, titleParts, type Range } from "../../palette/match";
import { isImagePath, splitByImageTokens } from "../composerEditor";
import { searchRanges, searchTerms, termRanges } from "./historySearch";

// More than a row's two lines ever hold, so a long prompt isn't drawn whole.
const DRAWN = 1200;
// How much is shown ahead of a word in a row that starts near it, at most.
const LEAD = 70;
// The letters of two lines, before the row has measured its own.
const ROOM = 160;
// What the mark between two parts takes: less than that left out is shown.
const GAP = 3;

// `word`: one of the words searched for is first found here.
export type RowPiece =
  | { kind: "text"; text: string; match: boolean; word?: boolean }
  | { kind: "image"; path: string; index: number; match: boolean; word?: boolean }
  | { kind: "file"; path: string }
  | { kind: "gap" };

export interface RowExcerpt {
  // Some of the prompt is left out.
  cut: boolean;
  pieces: RowPiece[];
}

interface Segment {
  start: number;
  end: number;
  // The attachment a token stands for; null for words.
  path: string | null;
  // An image's number among the prompt's, 0 for the rest.
  image: number;
}

function segmentsOf(text: string, images: Record<string, string>): Segment[] {
  let end = 0;
  let count = 0;
  return splitByImageTokens(text).map((seg) => {
    const start = end;
    end += seg.text.length;
    const path = (seg.image !== null && images[seg.image]) || null;
    return { start, end, path, image: path && isImagePath(path) ? ++count : 0 };
  });
}

const touches = ([start, end]: Range, seg: Segment) => start < seg.end && end > seg.start;

// The first place a word is found that the row can mark, null when there is
// none. A file's chip shows its name, not the token that matched.
function firstPlace(segments: Segment[], ranges: Range[]): Range | null {
  for (const range of ranges) {
    const seg = segments.find((s) => touches(range, s) && (s.path === null || s.image > 0));
    if (seg) return seg.path === null ? [Math.max(range[0], seg.start), range[1]] : [seg.start, seg.end];
  }
  return null;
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

// To a word's end, `tail` characters or less past the match.
function endNear(text: string, segments: Segment[], match: number, tail: number): number {
  const end = match + tail;
  if (end >= text.length) return text.length;
  const chip = segments.find((s) => s.path !== null && s.start < end && end < s.end);
  if (chip) return chip.end;
  const gap = text.slice(match, end + 1).search(/\s\S*$/);
  return gap === -1 ? match : match + gap;
}

// What surrounds each word, sharing `room` letters between them. The last part
// runs on, for the row to cut where its lines end.
function partsAround(text: string, segments: Segment[], places: Range[], room: number): Range[] {
  const share = Math.floor(room / places.length);
  const lead = Math.min(LEAD, Math.floor(share * 0.4));
  const parts: Range[] = [];
  for (const [start, end] of places) {
    const from = startNear(text, segments, start, lead);
    const to = endNear(text, segments, end, Math.max(0, share - lead - (end - start)));
    const last = parts[parts.length - 1];
    if (last && from <= last[1] + GAP) last[1] = Math.max(last[1], to);
    else parts.push([from, to]);
  }
  const last = parts[parts.length - 1];
  last[1] = Math.min(text.length, last[0] + DRAWN);
  return parts;
}

// The whole prompt as it was written, with the words found marked.
export function wholePrompt(text: string, images: Record<string, string>, search: string): RowPiece[] {
  return drawn(text, segmentsOf(text, images), [[0, text.length]], searchRanges(text, search)).pieces;
}

// What a row shows of a prompt: its beginning, or with `room`, about the letters
// its two lines hold, what surrounds each word found, on running lines so none
// is pushed out of the row again.
export function rowExcerpt(
  text: string,
  images: Record<string, string>,
  search: string,
  room: number | null,
): RowExcerpt {
  const segments = segmentsOf(text, images);
  const found = searchTerms(search).map((term) => termRanges(text, term));
  const places = found
    .map((ranges) => firstPlace(segments, ranges))
    .filter((place) => place !== null)
    .sort((a, b) => a[0] - b[0]);
  const near = places.length > 0 && (room !== null || places.some(([start]) => start >= DRAWN));
  const parts: Range[] = near
    ? partsAround(text, segments, places, room ?? ROOM)
    : [[0, Math.min(text.length, DRAWN)]];
  return drawn(text, segments, parts, mergeRanges(found.flat()), places, near);
}

function drawn(
  text: string,
  segments: Segment[],
  parts: Range[],
  ranges: Range[],
  places: Range[] = [],
  running = false,
): RowExcerpt {
  const shown = (part: string) => (running ? part.replace(/\s+/g, " ") : part);
  const isWord = (start: number, end: number) => places.some(([at]) => start <= at && at < end);
  const pieces: RowPiece[] = [];
  let shownTo = 0;
  for (const [from, to] of parts) {
    if (from > shownTo) pieces.push({ kind: "gap" });
    shownTo = to;
    for (const seg of segments) {
      if (seg.start >= to || seg.end <= from) continue;
      if (seg.path !== null) {
        if (!seg.image) pieces.push({ kind: "file", path: seg.path });
        else {
          const match = ranges.some((range) => touches(range, seg));
          const word = isWord(seg.start, seg.end);
          pieces.push({ kind: "image", path: seg.path, index: seg.image, match, ...(word && { word }) });
        }
        continue;
      }
      const start = Math.max(seg.start, from);
      const end = Math.min(seg.end, to);
      const inside = ranges
        .filter((range) => range[0] < end && range[1] > start)
        .map(([a, b]): Range => [Math.max(a, start) - start, Math.min(b, end) - start]);
      let at = start;
      for (const part of titleParts(text.slice(start, end), inside)) {
        const word = part.match && isWord(at, at + part.text.length);
        at += part.text.length;
        pieces.push({ kind: "text", text: shown(part.text), match: part.match, ...(word && { word }) });
      }
    }
  }
  return { cut: shownTo < text.length || pieces.some((piece) => piece.kind === "gap"), pieces };
}
