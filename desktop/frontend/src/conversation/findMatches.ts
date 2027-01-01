// What runs on within a line: words around it read on into it. Anything else
// starts a line of its own, so no match joins two paragraphs, rows or cells.
const INLINE = new Set(
  "A ABBR B BDI BDO BUTTON CITE CODE DEL EM FONT I INS KBD LABEL MARK Q S SAMP SMALL SPAN STRONG SUB SUP TIME U VAR".split(" "),
);
// Parts set apart by a gap rather than by a space: "Read" beside a file's name.
const APART = /(?:^|\s)gap-/;

// Lower case at the same length, so a place in it is the same place in `text`.
function lowered(text: string): string {
  const lower = text.toLowerCase();
  if (lower.length === text.length) return lower;
  let kept = "";
  for (const unit of text.split("")) {
    const low = unit.toLowerCase();
    kept += low.length === 1 ? low : unit;
  }
  return kept;
}

/** `text` as it's looked through: in lower case, any space as a plain one. */
export const findable = (text: string): string => lowered(text).replace(/\s/g, " ");

/** What to look for, from what was typed. */
export const findNeedle = (query: string): string => findable(query.trim()).replace(/ +/g, " ");

/** How to look, when it isn't for the words in any case. */
export interface FindHow {
  matchCase?: boolean;
  /** In place of the needle; a global one. */
  pattern?: RegExp;
}

/** Every match in what was looked through, down the page, as what it starts and
 *  ends in. Ranges are made for those asked for: the page keeps each range there
 *  is right through every change to it, and a letter has matches by the thousand. */
export class FoundMatches {
  private nodes: Text[] = [];
  private offsets: number[] = [];

  get count(): number {
    return this.nodes.length / 2;
  }

  add(from: Text, start: number, to: Text, end: number): void {
    this.nodes.push(from, to);
    this.offsets.push(start, end);
  }

  range(at: number): Range {
    const range = document.createRange();
    range.setStart(this.nodes[2 * at], this.offsets[2 * at]);
    range.setEnd(this.nodes[2 * at + 1], this.offsets[2 * at + 1]);
    return range;
  }

  ranges(from = 0, to = this.count): Range[] {
    return Array.from({ length: Math.max(0, Math.min(to, this.count) - from) }, (_, i) => this.range(from + i));
  }

  /** The first that starts in `within`, at `offset` when that's given; -1 with none. */
  startingIn(within: (node: Text) => boolean, offset?: number): number {
    for (let at = 0; at < this.count; at++) {
      if ((offset === undefined || this.offsets[2 * at] === offset) && within(this.nodes[2 * at])) return at;
    }
    return -1;
  }
}

// A line of the page as it reads, and which text node each part of it is.
class Line {
  private nodes: Text[] = [];
  private starts: number[] = [];
  private text = "";
  private apart = false;

  constructor(
    private readonly needle: string,
    private readonly found: FoundMatches,
    private readonly how: FindHow,
  ) {}

  space(): void {
    this.apart = true;
  }

  add(node: Text, code: boolean): void {
    const said = node.data;
    if (!said) return;
    const asWritten = this.how.matchCase || this.how.pattern;
    const text = asWritten ? (code ? said : said.replace(/\s/g, " ")) : code ? lowered(said) : findable(said);
    if (this.apart && this.text && !this.text.endsWith(" ") && !text.startsWith(" ")) this.text += " ";
    this.apart = false;
    this.nodes.push(node);
    this.starts.push(this.text.length);
    this.text += text;
  }

  end(): void {
    if (this.nodes.length > 0) this.find();
    this.nodes.length = 0;
    this.starts.length = 0;
    this.text = "";
    this.apart = false;
  }

  private find(): void {
    const { needle, text } = this;
    const { pattern } = this.how;
    let i = 0;
    if (pattern) {
      for (const match of text.matchAll(pattern)) {
        if (match[0]) i = this.put(match.index, match.index + match[0].length, i);
      }
      return;
    }
    let at = text.indexOf(needle);
    while (at !== -1) {
      const last = at + needle.length;
      i = this.put(at, last, i);
      at = text.indexOf(needle, last);
    }
  }

  // Keeps a match, looking for the node it starts in from number `i` on, and
  // gives that node's number for the next.
  private put(at: number, last: number, i: number): number {
    const { found, nodes, starts } = this;
    while (i + 1 < nodes.length && starts[i + 1] <= at) i++;
    let j = i;
    while (j + 1 < nodes.length && starts[j + 1] < last) j++;
    found.add(nodes[i], at - starts[i], nodes[j], last - starts[j]);
    return i;
  }
}

function look(within: Element, line: Line, code: boolean): void {
  let apart: boolean | undefined;
  for (let node = within.firstChild; node; node = node.nextSibling) {
    if (node.nodeType === Node.TEXT_NODE) {
      line.add(node as Text, code);
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.nodeName === "svg") continue;
    const element = node as Element;
    const inline = INLINE.has(element.nodeName);
    if (element.hasAttribute("data-find-skip")) {
      line.end();
    } else if (inline) {
      apart ??= APART.test(within.className);
      if (apart) line.space();
      look(element, line, code);
      if (apart) line.space();
    } else {
      line.end();
      look(element, line, code || element.nodeName === "PRE");
      line.end();
    }
  }
}

// Where `needle` (`findNeedle`) shows in what `root` says, line by line as it
// reads, code and bold words in it included. What's marked `data-find-skip` is
// left out.
export function findMatches(root: HTMLElement, needle: string, how: FindHow = {}): FoundMatches {
  const found = new FoundMatches();
  const line = new Line(needle, found, how);
  look(root, line, false);
  line.end();
  return found;
}
