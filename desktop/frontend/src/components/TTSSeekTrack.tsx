import { useRef, type KeyboardEvent, type MouseEvent } from "react";
import { useTTSStore } from "../store/tts";

const STEP_SECONDS = 5;

export function readingClock(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

// How far the reading has got, and where a click or an arrow key takes it.
export function TTSSeekTrack({
  className,
  fillClassName,
  knobClassName,
}: {
  className: string;
  fillClassName: string;
  knobClassName: string;
}) {
  const progress = useTTSStore((s) => s.progress);
  const duration = useTTSStore((s) => s.duration);
  const seekTo = useTTSStore((s) => s.seekTo);
  const track = useRef<HTMLDivElement>(null);
  const pct = Math.min(100, Math.max(0, progress));
  const elapsed = (pct / 100) * duration;

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const rect = track.current?.getBoundingClientRect();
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

  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label="Reading position"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={duration > 0 ? `${readingClock(elapsed)} of ${readingClock(duration)}` : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      className={`group relative cursor-pointer outline-none ${className}`}
    >
      <div
        className={`absolute inset-y-0 left-0 transition-[width] duration-150 ${fillClassName}`}
        style={{ width: `${pct}%` }}
      />
      <div
        className={`absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${knobClassName}`}
        style={{ left: `calc(${pct}% - 5px)` }}
      />
    </div>
  );
}
