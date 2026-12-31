import type { KeyboardEvent, PointerEvent } from "react";
import { seekChatAudio } from "../../../store/chatAudio";
import { clock } from "../../mediaPreview";

const STEP_SECONDS = 5;

// How far a sound has got, and where a press, a drag or an arrow key takes it.
export function MediaAudioTrack({
  name,
  track,
  time,
  length,
}: {
  name: string;
  track: string;
  time: number;
  length: number;
}) {
  const share = length > 0 ? Math.min(1, time / length) : 0;
  const seek = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    seekChatAudio(track, Math.min(Math.max(0, (e.clientX - box.left) / Math.max(box.width, 1)), 1) * length);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" ? STEP_SECONDS : e.key === "ArrowLeft" ? -STEP_SECONDS : 0;
    if (!step || length === 0) return;
    e.preventDefault();
    seekChatAudio(track, Math.min(time + step, length));
  };
  return (
    <div
      role="slider"
      tabIndex={length > 0 ? 0 : -1}
      aria-label={`Position in ${name}`}
      aria-valuemin={0}
      aria-valuemax={Math.round(length)}
      aria-valuenow={Math.round(time)}
      aria-valuetext={`${clock(time)} of ${clock(length)}`}
      aria-disabled={length === 0 || undefined}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (length === 0 || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        seek(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e);
      }}
      className={`group/track flex h-6 min-w-0 flex-1 touch-none items-center outline-none ${length > 0 ? "cursor-pointer" : ""}`}
    >
      <span className="relative h-1 flex-1 rounded-sm bg-[color-mix(in_srgb,var(--text-primary)_16%,transparent)]">
        <span className="absolute inset-y-0 left-0 rounded-sm bg-[var(--text-primary)]" style={{ width: `${share * 100}%` }} />
        {length > 0 && (
          <span
            className="absolute top-1/2 -ml-[5.5px] -mt-[5.5px] size-[11px] rounded-full bg-[var(--text-primary)] group-focus-visible/track:ring-2 group-focus-visible/track:ring-[var(--accent-blue)]"
            style={{ left: `${share * 100}%` }}
          />
        )}
      </span>
    </div>
  );
}
