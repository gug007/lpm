import { useTTSStore } from "../store/tts";
import { nextPart } from "../tts/speechParts";

export const BACK_SECONDS = 5;

/** How far into the reading the voice is, in whole seconds. */
export const useElapsedSeconds = (): number =>
  useTTSStore((s) => Math.round((Math.min(100, Math.max(0, s.progress)) / 100) * s.duration));

/** What a player of the reading aloud shows and what its buttons do. */
export function useReadAloudControls() {
  const status = useTTSStore((s) => s.status);
  const duration = useTTSStore((s) => s.duration);
  const togglePause = useTTSStore((s) => s.togglePause);
  const seekBack = useTTSStore((s) => s.seekBack);
  const lastPart = useTTSStore((s) => nextPart(s.parts, s.at) === null);
  const skipPart = useTTSStore((s) => s.skipPart);
  const stop = useTTSStore((s) => s.stopReading);
  const loading = status === "loading";
  const playing = status === "playing";
  return {
    loading,
    playing,
    duration,
    toggleLabel: loading ? "Preparing voice" : playing ? "Pause" : "Play",
    togglePause,
    seekBack: () => seekBack(BACK_SECONDS),
    lastPart,
    skipPart,
    stop,
  };
}
