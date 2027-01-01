import { useTTSStore } from "../store/tts";
import { chordLabel } from "../keys";
import { PAUSE_CHORD, STOP_CHORD } from "../tts/readChord";
import { nextPart } from "../tts/speechParts";

export const BACK_SECONDS = 5;
export const STOP_HINT = `Stop reading  ·  ${chordLabel(STOP_CHORD)}`;

/** What a player of the reading aloud shows and what its buttons do. */
export function useReadAloudControls() {
  const status = useTTSStore((s) => s.status);
  const progress = useTTSStore((s) => s.progress);
  const duration = useTTSStore((s) => s.duration);
  const togglePause = useTTSStore((s) => s.togglePause);
  const seekBack = useTTSStore((s) => s.seekBack);
  const lastPart = useTTSStore((s) => nextPart(s.parts, s.at) === null);
  const skipPart = useTTSStore((s) => s.skipPart);
  const stop = useTTSStore((s) => s.stopReading);
  const loading = status === "loading";
  const playing = status === "playing";
  const toggleLabel = loading ? "Preparing voice" : playing ? "Pause" : "Resume";
  return {
    status,
    loading,
    playing,
    duration,
    elapsed: (Math.min(100, Math.max(0, progress)) / 100) * duration,
    toggleLabel,
    toggleHint: loading ? toggleLabel : `${toggleLabel}  ·  ${chordLabel(PAUSE_CHORD)}`,
    togglePause,
    seekBack: () => seekBack(BACK_SECONDS),
    lastPart,
    skipPart,
    stop,
  };
}
