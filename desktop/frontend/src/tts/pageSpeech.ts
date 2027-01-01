import { basename } from "../path";
import { DECORATIVE, sayRanges } from "./markdownToSpeech";
import { lastAtOrBefore, SPEAKABLE, STOP } from "./timedWords";

// A rendered message as the voice reads it: its words in order, each with the
// stretch of the page it came from, so the word being heard can be marked
// where it shows without touching the markup. Code blocks (all but a block of
// plain text marked `data-speech`), buttons and whatever is marked
// `data-speech-skip` or `data-find-skip` aren't read; each block (paragraph,
// list item, heading, table cell, a line of plain text) is a line of its own,
// which both engines take as a pause.

/** A place on the page. Not a live Range, which the browser keeps up with every
 *  change to the document: a long file has thousands of words. */
type Place = [Text, number];

export interface PageWord {
  /** Where the word is in the spoken text. */
  start: number;
  end: number;
  /** The word on the page, without the punctuation around it. */
  from: Place;
  to: Place;
  /** Where the word ends on the page with its punctuation, which a sentence's mark takes in. */
  tokenEnd: Place;
  sentence: number;
}

export interface PageSpeech {
  text: string;
  words: PageWord[];
  /** Each sentence's first and last word. */
  sentences: { first: number; last: number }[];
  /** Where in the text each paragraph, heading and whole list or table starts. */
  parts: number[];
}

const SKIP = "pre:not([data-speech]), button, svg, img, video, audio, [data-speech-skip], [data-find-skip], [aria-hidden='true']";
const BLOCKS = new Set([
  "P", "LI", "UL", "OL", "DL", "DT", "DD", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE",
  "TABLE", "THEAD", "TBODY", "TR", "TD", "TH", "DIV", "SECTION", "ARTICLE", "FIGURE", "FIGCAPTION",
  "DETAILS", "SUMMARY", "HR", "BR", "PRE",
]);
// Read as one part, whatever is in them.
const WHOLE = "ul, ol, dl, table";
const URL = /^\(?(?:https?:\/\/|www\.)/i;
const DASH = /^[—–-]+$/;
const FILE = /\.[A-Za-z]\w{0,5}(?::\d+)*$/;

export function pageSpeech(root: HTMLElement): PageSpeech {
  const speech: PageSpeech = { text: "", words: [], sentences: [], parts: [] };
  let run = "";
  let nodes: Text[] = [];
  let offsets: number[] = [];
  let newBlock = true;
  let inPre = false;
  // The list or table being read, and the one the last part was.
  let whole: Element | null = null;
  let lastWhole: Element | null = null;
  let partDue = true;

  const addText = (node: Text) => {
    const value = node.data;
    for (let i = 0; i < value.length; i++) {
      if (inPre && value[i] === "\n") {
        endBlock();
        continue;
      }
      if (/\s/.test(value[i])) {
        if (!run || run.endsWith(" ")) continue;
        run += " ";
      } else {
        run += value[i];
      }
      nodes.push(node);
      offsets.push(i);
    }
  };

  const endBlock = () => {
    for (const m of run.matchAll(/\S+/g)) {
      const spoken = spokenForm(m[0]);
      if (!spoken) {
        pauseAfterLast(speech, m[0], newBlock);
        continue;
      }
      const last = m.index + m[0].length - 1;
      const prev = speech.words[speech.words.length - 1];
      if (!prev || newBlock || STOP.test(speech.text.slice(prev.start, prev.end))) {
        speech.sentences.push({ first: speech.words.length, last: speech.words.length });
      }
      if (speech.text) speech.text += newBlock ? "\n" : " ";
      newBlock = false;
      if (partDue) {
        if (!whole || whole !== lastWhole) speech.parts.push(speech.text.length);
        lastWhole = whole;
        partDue = false;
      }
      speech.words.push({
        start: speech.text.length,
        end: speech.text.length + spoken.length,
        ...wordPlace(m[0], m.index, nodes, offsets),
        tokenEnd: [nodes[last], offsets[last] + 1],
        sentence: speech.sentences.length - 1,
      });
      speech.text += spoken;
      speech.sentences[speech.sentences.length - 1].last = speech.words.length - 1;
    }
    run = "";
    nodes = [];
    offsets = [];
    newBlock = true;
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) return addText(node as Text);
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    const block = BLOCKS.has(el.tagName);
    if (block) endBlock();
    // A line broken inside a paragraph goes on with it.
    if (block && el.tagName !== "BR") partDue = true;
    const outermost = !whole && el.matches(WHOLE);
    if (outermost) whole = el;
    if (!el.matches(SKIP)) {
      const pre = el.tagName === "PRE";
      if (pre) inPre = true;
      el.childNodes.forEach(walk);
      if (pre) inPre = false;
    }
    if (block) {
      endBlock();
      if (el.tagName !== "BR") partDue = true;
    }
    if (outermost) whole = null;
  };

  walk(root);
  endBlock();
  return speech;
}

function rangeBetween(from: Place, to: Place): Range {
  const range = document.createRange();
  range.setStart(...from);
  range.setEnd(...to);
  return range;
}

export const wordRange = (word: PageWord): Range => rangeBetween(word.from, word.to);

/** The sentence `word` is in, as one range on the page. */
export function sentenceRange(speech: PageSpeech, word: PageWord): Range {
  const { first, last } = speech.sentences[word.sentence];
  return rangeBetween(speech.words[first].from, speech.words[last].tokenEnd);
}

/** The word that starts at or before `at` in the spoken text. */
export const wordAtChar = (words: PageWord[], at: number) => lastAtOrBefore(words, (w) => w.start, at);

/** The word shown at a point on the screen, if one is read there. */
export function wordAtPoint(speech: PageSpeech, x: number, y: number): PageWord | null {
  const caret = document.caretRangeFromPoint?.(x, y);
  if (!caret) return null;
  const point = document.createRange();
  point.setStart(caret.startContainer, caret.startOffset);
  point.collapse(true);
  return speech.words.find((w) => point.comparePoint(...w.from) <= 0 && point.comparePoint(...w.to) >= 0) ?? null;
}

/** The first word that starts in or after `place`. */
export function wordFrom(speech: PageSpeech, place: Range): PageWord | null {
  return speech.words.find((w) => place.comparePoint(...w.from) >= 0) ?? null;
}

// How a word is said: links are skipped, decoration dropped, and a file path
// is just its file — "src/components/App.tsx" reads as "App.tsx".
function spokenForm(raw: string): string | null {
  if (URL.test(raw)) return null;
  let word = sayRanges(raw.replace(DECORATIVE, ""));
  const file = basename(word, true);
  if (file !== word && FILE.test(file.replace(/[,.;:!?)]+$/, "")) && /\p{L}/u.test(file)) word = file;
  return SPEAKABLE.test(word) ? word : null;
}

// A dash between words isn't said, but it is a pause: the word before it takes a comma.
function pauseAfterLast(speech: PageSpeech, raw: string, newBlock: boolean) {
  const last = speech.words[speech.words.length - 1];
  if (!last || newBlock || !DASH.test(raw) || last.end !== speech.text.length) return;
  if (/[\p{P}]$/u.test(speech.text.slice(last.start, last.end))) return;
  speech.text += ",";
  last.end++;
}

// The word's letters and digits on the page, leaving the punctuation around it unmarked.
function wordPlace(raw: string, index: number, nodes: Text[], offsets: number[]): { from: Place; to: Place } {
  let a = 0;
  let b = raw.length - 1;
  while (a < b && !SPEAKABLE.test(raw[a])) a++;
  while (b > a && !SPEAKABLE.test(raw[b])) b--;
  return { from: [nodes[index + a], offsets[index + a]], to: [nodes[index + b], offsets[index + b] + 1] };
}
