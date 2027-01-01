import { useCallback, useEffect, useRef, type RefObject } from "react";
import { LoaderCircle, Square, Volume2 } from "lucide-react";
import { useSettingsStore } from "../../store/settings";
import { useTTSStore, type ReadingOrigin } from "../../store/tts";
import { markReading } from "../../tts/markReading";
import { pageSpeech } from "../../tts/pageSpeech";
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

  useEffect(() => {
    const root = shown.current;
    if (!reading || !root) return;
    return markReading(root, scroller.current, source, (_, word) => useTTSStore.getState().readFrom(word.start));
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
