import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { clock } from "../mediaTime";
import { useTTSStore } from "../store/tts";

const STEP_SECONDS = 5;

/** What a track of the reading needs: where it has got, and a click or an arrow key moving it. */
export function useSeekTrack() {
  const progress = useTTSStore((s) => s.progress);
  const duration = useTTSStore((s) => s.duration);
  const seekTo = useTTSStore((s) => s.seekTo);
  const ref = useRef<HTMLDivElement>(null);
  const pct = Math.min(100, Math.max(0, progress));
  const elapsed = (pct / 100) * duration;

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || duration === 0) return;
    seekTo(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (duration === 0) return;
    const step = e.key === "ArrowRight" ? STEP_SECONDS : e.key === "ArrowLeft" ? -STEP_SECONDS : 0;
    if (!step) return;
    e.preventDefault();
    seekTo(elapsed + step);
  };

  return {
    pct,
    slider: {
      ref,
      role: "slider",
      tabIndex: 0,
      "aria-label": "Reading position",
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      "aria-valuenow": Math.round(pct),
      "aria-valuetext": duration > 0 ? `${clock(elapsed)} of ${clock(duration)}` : undefined,
      onClick,
      onKeyDown,
    },
  };
}
