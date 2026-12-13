import { useTTSStore } from "../store/tts";
import { readingClock } from "./TTSSeekTrack";

/** How long the reading aloud has left, to the second, or … until its voice
 *  is ready. */
export function ReadingLeft() {
  const left = useTTSStore((s) =>
    s.status === "loading" || s.duration <= 0 ? null : Math.round(s.duration * (1 - s.progress / 100)),
  );
  return <span className="tabular-nums">{left === null ? "…" : readingClock(left)}</span>;
}
