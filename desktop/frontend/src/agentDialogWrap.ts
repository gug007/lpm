// Rows an agent's CLI wrapped, put back together (agentDialog.ts). It moves a word
// that doesn't fit to the next row, and breaks one longer than a row at the edge: a
// path, or a sentence in Chinese or Japanese, which has no spaces in it.

import { textWidth } from "./charWidth";

// A row this close to the screen's width was wrapped by the CLI itself, so the
// indented row under it carries on the same label rather than describing it.
export const WRAP_MARGIN = 25;
// How far short of the edge the CLI may break a row it wraps.
const EDGE_SLACK = 6;
// A broken word fills its row up to the dialog's margin, but for one column where a
// wide character didn't fit.
const BROKEN_SLACK = 3;
// What a row starts with before its text: its indent, and the gutter beside it.
const LEAD = /^\s*(?:[│╭]\s*)?/;

const rowText = (row: string) => row.replace(LEAD, "").trimEnd();
const firstWord = (row: string) => rowText(row).split(/\s/, 1)[0];
const lastWord = (row: string) => row.trimEnd().split(/\s/).pop()!;

/** How many columns of the screen `row` reaches over. */
export const rowWidth = (row: string) => textWidth(row.trimEnd());

/** Whether the CLI broke `row` off `above`: its first word wouldn't have fit. */
export function wrapped(above: string, row: string, cols: number): boolean {
  return rowWidth(above) + 1 + textWidth(firstWord(row)) > cols - EDGE_SLACK;
}

/** Whether it broke a word in two there, one too long for a row of its own. */
function brokeWord(above: string, row: string, cols: number): boolean {
  const width = rowWidth(above);
  const room = width - textWidth(LEAD.exec(row)![0]);
  return width >= cols - BROKEN_SLACK && textWidth(lastWord(above)) + textWidth(firstWord(row)) > room;
}

/** `said`, whose last row is `above`, with `row` that carries it on. */
export function joinWrapped(said: string, above: string, row: string, cols: number): string {
  return `${said}${brokeWord(above, row, cols) ? "" : " "}${rowText(row)}`;
}

/** Whether `row`, in a label's column under `above`, carries that label on: its
 *  first word wouldn't have fit up there, and it starts no new label, each of which
 *  starts with a capital. A label the agent wrote (`asked`) has its description
 *  there, which can start with a word as long as a path: a short label is whole. */
export function carriesOn(above: string, row: string, cols: number, asked = false): boolean {
  if (brokeWord(above, row, cols)) return true;
  const start = rowText(row).match(/^./u)?.[0] ?? "";
  if (!wrapped(above, row, cols) || /\p{Lu}/u.test(start)) return false;
  return !asked || rowWidth(above) >= cols - (textWidth(start) > 1 ? EDGE_SLACK : WRAP_MARGIN);
}
