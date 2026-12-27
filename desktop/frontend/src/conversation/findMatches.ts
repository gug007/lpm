import { FIND_RESULT_LIMIT } from "../components/terminal/terminalFind";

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

// A line of the page as it reads, and which text node each part of it is.
class Line {
  private nodes: Text[] = [];
  private starts: number[] = [];
  private text = "";
  private apart = false;

  constructor(
    private readonly needle: string,
    private readonly ranges: Range[],
  ) {}

  space(): void {
    this.apart = true;
  }

  add(node: Text, code: boolean): void {
    const said = node.data;
    if (!said) return;
    const text = code ? lowered(said) : findable(said);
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
    const { needle, ranges, nodes, starts, text } = this;
    let at = text.indexOf(needle);
    let i = 0;
    while (at !== -1 && ranges.length < FIND_RESULT_LIMIT) {
      const last = at + needle.length;
      while (i + 1 < nodes.length && starts[i + 1] <= at) i++;
      let j = i;
      while (j + 1 < nodes.length && starts[j + 1] < last) j++;
      const range = document.createRange();
      range.setStart(nodes[i], at - starts[i]);
      range.setEnd(nodes[j], last - starts[j]);
      ranges.push(range);
      at = text.indexOf(needle, last);
    }
  }
}

function look(within: Element, line: Line, ranges: Range[], code: boolean): void {
  let apart: boolean | undefined;
  for (let node = within.firstChild; node && ranges.length < FIND_RESULT_LIMIT; node = node.nextSibling) {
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
      look(element, line, ranges, code);
      if (apart) line.space();
    } else {
      line.end();
      look(element, line, ranges, code || element.nodeName === "PRE");
      line.end();
    }
  }
}

// Where `needle` (`findNeedle`) shows in what `root` says, line by line as it
// reads, code and bold words in it included. What's marked `data-find-skip` is
// left out.
export function matchRanges(root: HTMLElement, needle: string): Range[] {
  const ranges: Range[] = [];
  const line = new Line(needle, ranges);
  look(root, line, ranges, false);
  line.end();
  return ranges;
}
