import type { ReviewComment } from "./reviewComments";

/** Both sides of a file, as a diff has them. */
export interface FileSides {
  original?: string;
  modified?: string;
}

const linesOf = (text: string) => text.split(/\r\n|\r|\n/);
const only = (found: number[]) => (found.length === 1 ? found[0] : null);

/** `note`, written on `was`, on the same code in `now`. Null when that code is
 *  gone, or is there more than once and nothing beside it tells which it was. */
export function placeNote(note: ReviewComment, was: FileSides | undefined, now: FileSides | undefined): ReviewComment | null {
  if (note.line === undefined || !was || !now) return null;
  const side = note.side === "old" ? "original" : "modified";
  const before = linesOf(was[side] ?? "");
  const after = linesOf(now[side] ?? "");
  const first = note.line - 1;
  const last = (note.endLine ?? note.line) - 1;
  if (last >= before.length) return null;
  const code = before.slice(first, last + 1);
  if (was[side] === now[side]) return note;

  const same: number[] = [];
  for (let i = 0; i + code.length <= after.length; i++) {
    if (code.every((line, n) => after[i + n] === line)) same.push(i);
  }
  const besideTheSame = same.filter(
    (i) =>
      (first > 0 && i > 0 && before[first - 1] === after[i - 1]) ||
      (last + 1 < before.length && i + code.length < after.length && before[last + 1] === after[i + code.length]),
  );
  const telling = code.some((line) => /[\p{L}\p{N}]/u.test(line));
  const at = only(besideTheSame) ?? (telling ? only(same) : null);
  if (at === null) return null;
  return { ...note, line: at + 1, endLine: note.endLine === undefined ? undefined : at + code.length };
}
