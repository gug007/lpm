import { useCallback, useEffect, useRef, type RefObject } from "react";
import { LoaderCircle, Square, Volume2 } from "lucide-react";
import { useSettingsStore } from "../../store/settings";
import { useTTSStore, type ReadingOrigin } from "../../store/tts";
import { pageSpeech, sentenceRange, wordAtChar, wordAtPoint, type PageSpeech } from "../../tts/pageSpeech";
import { followReading } from "../../tts/followReading";
import { clearSpeech, markSpeech } from "../../tts/speechMarks";
import type { EntryAction } from "./ConversationEntryActions";

// Reads an answer aloud as it shows on the page, marking the sentence and the
// word being heard and keeping them in view until the reader scrolls away. A
// double-click on a word of the answer being read goes on from that word.
// Null until reading aloud is turned on in Settings.
export function useReadAloud(
  shown: RefObject<HTMLElement | null>,
  source: string,
  scroller: RefObject<HTMLElement | null>,
  origin?: () => ReadingOrigin,
): (EntryAction & { onClick: () => void; start: () => void }) | null {
  const enabled = useSettingsStore((s) => Boolean(s.ttsEnabled));
  const status = useTTSStore((s) => (s.source === source ? s.status : "idle"));
  const read = useTTSStore((s) => s.read);
  const stop = useTTSStore((s) => s.stopReading);
  const reading = status !== "idle";
  const latestOrigin = useRef(origin);
  latestOrigin.current = origin;

  // Marked straight from the store, so the answer isn't drawn again for every
  // word. The page's words are found again after the answer is redrawn — a path
  // turning into a link replaces the text its ranges point into.
  useEffect(() => {
    const root = shown.current;
    if (!reading || !root) return;
    const me = Symbol("read-aloud");
    const follow = scroller.current && followReading(scroller.current);
    let speech: PageSpeech | null = null;
    let sentence = -1;
    const mark = (at: number | null) => {
      if (at === null) return;
      speech ??= pageSpeech(root);
      const word = wordAtChar(speech.words, at);
      if (!word) return;
      markSpeech(me, word.sentence === sentence ? null : sentenceRange(speech, word), word.range);
      sentence = word.sentence;
      follow?.to(word.range);
    };
    const watcher = new MutationObserver(() => {
      speech = null;
      sentence = -1;
    });
    watcher.observe(root, { subtree: true, childList: true, characterData: true });
    const readFromWord = (e: MouseEvent) => {
      speech ??= pageSpeech(root);
      const word = wordAtPoint(speech, e.clientX, e.clientY);
      if (!word) return;
      window.getSelection()?.removeAllRanges();
      follow?.resume();
      useTTSStore.getState().readFrom(word.start);
    };
    root.addEventListener("dblclick", readFromWord);
    mark(useTTSStore.getState().at);
    const unsubscribe = useTTSStore.subscribe((s, prev) => {
      if (s.source === source && s.at !== prev.at) mark(s.at);
    });
    return () => {
      unsubscribe();
      root.removeEventListener("dblclick", readFromWord);
      watcher.disconnect();
      follow?.stop();
      clearSpeech(me);
    };
  }, [reading, shown, source, scroller]);

  const start = useCallback(() => {
    if (shown.current) void read(pageSpeech(shown.current), source, latestOrigin.current?.() ?? null);
  }, [read, shown, source]);

  if (!enabled) return null;
  return {
    label: reading ? "Stop reading" : "Read aloud",
    icon: status === "loading" ? LoaderCircle : reading ? Square : Volume2,
    spin: status === "loading",
    active: reading,
    onClick: reading ? stop : start,
    start,
  };
}
