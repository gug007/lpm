import { useTTSStore } from "../store/tts";
import { followReading } from "./followReading";
import { pageSpeech, sentenceRange, wordAtChar, wordAtPoint, wordRange, type PageSpeech, type PageWord } from "./pageSpeech";
import { placeIn } from "./placeIn";
import { clearSpeech, markSpeech } from "./speechMarks";

/**
 * While `source` is read: marks the sentence and the word being heard in `root`
 * and keeps them in view, and hands a double-clicked word to `pick`. Returns
 * what ends it.
 *
 * Marked straight from the store, so the page isn't drawn again for every word.
 * Its words are found again after it's redrawn — a path turning into a link
 * replaces the text they were found in — and where its text has changed since
 * it was read out, only what both have in common is marked.
 */
export function markReading(
  root: HTMLElement,
  scroller: HTMLElement | null,
  source: string,
  pick: (speech: PageSpeech, word: PageWord) => void,
): () => void {
  const me = Symbol("read-aloud");
  const follow = scroller && followReading(scroller);
  let page: { speech: PageSpeech; placeOf: (at: number) => number | null } | null = null;
  let sentence = -1;

  const drawn = () => {
    if (!page) {
      const speech = pageSpeech(root);
      page = { speech, placeOf: placeIn(useTTSStore.getState().text, speech.text) };
    }
    return page;
  };
  const redraw = () => {
    page = null;
    sentence = -1;
  };
  const mark = (at: number | null) => {
    if (at === null) return;
    const { speech, placeOf } = drawn();
    const place = placeOf(at);
    const word = place === null ? null : wordAtChar(speech.words, place);
    if (!word) {
      clearSpeech(me);
      sentence = -1;
      return;
    }
    const range = wordRange(word);
    markSpeech(me, word.sentence === sentence ? null : sentenceRange(speech, word), range);
    sentence = word.sentence;
    follow?.to(range);
  };
  const watcher = new MutationObserver(redraw);
  watcher.observe(root, { subtree: true, childList: true, characterData: true });
  const onDoubleClick = (e: MouseEvent) => {
    const { speech } = drawn();
    const word = wordAtPoint(speech, e.clientX, e.clientY);
    if (!word) return;
    window.getSelection()?.removeAllRanges();
    follow?.resume();
    pick(speech, word);
  };
  root.addEventListener("dblclick", onDoubleClick);
  mark(useTTSStore.getState().at);
  const unsubscribe = useTTSStore.subscribe((s, prev) => {
    if (s.source !== source) return;
    if (s.text !== prev.text) redraw();
    if (s.at !== prev.at) mark(s.at);
  });
  return () => {
    unsubscribe();
    root.removeEventListener("dblclick", onDoubleClick);
    watcher.disconnect();
    follow?.stop();
    clearSpeech(me);
  };
}
