/** Lines of code in a scrolling box, by where the reader is in it. */
export interface LinesLeft {
  below: number;
  total: number;
}

/** A run of lines, one under the other: how many, and where each one ends. */
interface Lines {
  count: number;
  bottomOf: (index: number) => number;
}

function textLines(pre: HTMLElement): Lines | null {
  const node = pre.firstChild;
  if (!(node instanceof Text)) return null;
  const ends: number[] = [];
  const text = node.data.replace(/\n+$/, "");
  for (let at = text.indexOf("\n"); at !== -1; at = text.indexOf("\n", at + 1)) ends.push(at);
  ends.push(text.length);
  const range = document.createRange();
  return {
    count: ends.length,
    bottomOf: (index) => {
      // An empty line has nothing to measure: it goes by the one before it.
      let line = index;
      while (line > 0 && ends[line] === ends[line - 1] + 1) line--;
      if (ends[line] === 0) return pre.getBoundingClientRect().top;
      range.setStart(node, ends[line] - 1);
      range.setEnd(node, ends[line]);
      return range.getBoundingClientRect().bottom;
    },
  };
}

function rowLines(list: HTMLElement): Lines {
  const rows = list.children;
  return { count: rows.length, bottomOf: (index) => rows[index].getBoundingClientRect().bottom };
}

// The first line that ends below `bottom`, by halves: a long command is
// measured in a few reads, however often it's scrolled.
function firstBelow(lines: Lines, bottom: number): number {
  let low = 0;
  let high = lines.count;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (lines.bottomOf(mid) > bottom) high = mid;
    else low = mid + 1;
  }
  return low;
}

/** How many of the lines of code in `box` end below `bottom`, those folded away
 *  behind their own button counted in. */
export function linesLeft(box: HTMLElement, bottom: number): LinesLeft {
  let below = 0;
  let total = 0;
  for (const el of box.querySelectorAll<HTMLElement>("pre, [data-code-rows], [data-folded-lines]")) {
    if (el.dataset.foldedLines) {
      below += Number(el.dataset.foldedLines);
      total += Number(el.dataset.foldedLines);
      continue;
    }
    const lines = el.dataset.codeRows === undefined ? textLines(el) : rowLines(el);
    if (!lines) continue;
    below += lines.count - firstBelow(lines, bottom);
    total += lines.count;
  }
  return { below, total };
}
