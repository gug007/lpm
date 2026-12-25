import { useEffect, useState } from "react";
import { clock } from "../../dictation/discard";

interface DictationTimerProps {
  startedAt: number | null;
  // Stops counting once the recording ends, holding its length.
  running: boolean;
}

export function DictationTimer({ startedAt, running }: DictationTimerProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  return (
    <span className="w-8 shrink-0 text-right text-[11.5px] tabular-nums text-[var(--dictation-muted)]">
      {clock(startedAt ? now - startedAt : 0)}
    </span>
  );
}
