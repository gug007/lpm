import { canHighlight } from "../conversation/findHighlights";

// The sentence and word being read aloud, marked with the CSS Custom Highlight
// API so a message's markup stays as React drew it. One reading at a time, so
// one owner: a message clearing its marks can't wipe the next one's. Where the
// webview lacks the API, reading goes on unmarked.
//
// The marks are changed in place, never swapped for new ones: WebKit repaints a
// range added to or cleared from a highlight, but not what a replaced highlight
// covered, so each sentence read would stay painted.

let owner: symbol | null = null;
let marks: { sentence: Highlight; word: Highlight } | null = null;

function speechMarks() {
  if (!marks) {
    marks = { sentence: new Highlight(), word: new Highlight() };
    marks.word.priority = 1;
    CSS.highlights.set("speech-sentence", marks.sentence);
    CSS.highlights.set("speech-word", marks.word);
  }
  return marks;
}

/** Marks `word` and, when given, a new `sentence`; null keeps the sentence marked. */
export function markSpeech(who: symbol, sentence: Range | null, word: Range): void {
  owner = who;
  if (!canHighlight()) return;
  const mark = speechMarks();
  if (sentence) {
    mark.sentence.clear();
    mark.sentence.add(sentence);
  }
  mark.word.clear();
  mark.word.add(word);
}

export function clearSpeech(who: symbol): void {
  if (owner !== who) return;
  owner = null;
  marks?.sentence.clear();
  marks?.word.clear();
}

export function scrollerOf(el: Element | null): HTMLElement | null {
  for (let node = el; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node as HTMLElement;
    }
  }
  return null;
}
