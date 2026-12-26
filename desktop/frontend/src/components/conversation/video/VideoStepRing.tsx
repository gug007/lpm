import { Video } from "lucide-react";
import { shownPercent, stepShare, type VideoInProgress } from "../../../videoProgress";

const LINE = 3.5;

// How far the step a video is on is, as a ring around the number. A step with
// nothing to measure keeps the ring empty.
export function VideoStepRing({ video, size }: { video: VideoInProgress; size: number }) {
  const percent = shownPercent(video);
  const share = video.now?.percent === undefined ? 0 : stepShare(video);
  const ring = { cx: size / 2, cy: size / 2, r: (size - LINE) / 2 };
  return (
    <span
      style={{ width: size, height: size, fontSize: size > 50 ? 13 : 11 }}
      className="relative flex items-center justify-center rounded-full bg-black/60 font-semibold tabular-nums"
    >
      <svg aria-hidden width={size} height={size} fill="none" strokeWidth={LINE} className="absolute inset-0">
        <circle {...ring} stroke="rgba(255,255,255,.22)" />
        {share > 0 && (
          <circle
            {...ring}
            pathLength={100}
            strokeDasharray={`${Math.round(share * 100)} 100`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            className="stroke-[var(--accent-violet)] transition-[stroke-dasharray] duration-500"
          />
        )}
      </svg>
      {percent ?? <Video size={Math.round(size / 3)} aria-hidden />}
    </span>
  );
}
