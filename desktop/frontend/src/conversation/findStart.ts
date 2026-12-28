// Nearer than this to where find left it, the match is where the reader last saw it.
const MOVED = 40;

const topOf = (at: Element | Range) => at.getBoundingClientRect().top;

// The row across `y`, found by halves: a long chat has them by the hundred.
function rowAt(scroller: Element, y: number): Element | undefined {
  const rows = scroller.querySelectorAll("[data-row]");
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (rows[mid].getBoundingClientRect().bottom > y) high = mid;
    else low = mid + 1;
  }
  return rows[low] ?? rows[rows.length - 1];
}

/** Where the reader was as they began to type what to find. Each letter looks on
 *  from there, not from where the letters before took them, until they move. */
export class FindStart {
  // As how far down a row it is: rows above can load or grow meanwhile.
  private from: { row: Element; down: number } | null = null;
  private left: { match: Range; top: number } | null = null;

  /** How far down the window it is now. */
  y(scroller: Element): number {
    if (this.from?.row.isConnected) return topOf(this.from.row) + this.from.down;
    const top = topOf(scroller);
    const row = rowAt(scroller, top);
    this.from = row ? { row, down: top - topOf(row) } : null;
    return top;
  }

  /** Find went to `match`, and leaves it here on the screen. */
  leave(match: Range, scroller: Element): void {
    this.left = { match, top: topOf(match) - topOf(scroller) };
  }

  /** More is typed: it's looked for from where the reader is now if they've moved since. */
  typed(scroller: Element): void {
    const { left } = this;
    if (left && Math.abs(topOf(left.match) - topOf(scroller) - left.top) >= MOVED) this.forget();
  }

  forget(): void {
    this.from = null;
    this.left = null;
  }
}
