import { useElapsedSeconds } from "../hooks/useReadAloudControls";
import { clock } from "../mediaTime";
import { useTTSStore } from "../store/tts";

// How far the reading aloud is and how long it takes, once that's known. By
// itself, so a player isn't drawn again for every word.
export function ReadingClock({ className = "" }: { className?: string }) {
  const duration = useTTSStore((s) => s.duration);
  const elapsed = useElapsedSeconds();
  if (duration <= 0) return null;
  return (
    <span className={`shrink-0 tabular-nums ${className}`}>
      {clock(elapsed)} / {clock(duration)}
    </span>
  );
}
