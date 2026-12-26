import { ANSWER_VIDEO_STEPS } from "../conversation/answerVideo";
import { stepShare, type VideoInProgress } from "../videoProgress";

// The four steps of a video being made, the one it's on filled as far as it is.
export function VideoSteps({
  video,
  fill = "bg-[var(--accent-violet)]",
  className = "",
}: {
  video: VideoInProgress;
  fill?: string;
  className?: string;
}) {
  return (
    <span aria-hidden className={`flex gap-1 ${className}`}>
      {ANSWER_VIDEO_STEPS.map((step, i) => (
        <span
          key={step}
          className="h-[3px] flex-1 overflow-hidden rounded-sm bg-[color-mix(in_srgb,var(--text-primary)_16%,transparent)]"
        >
          <span
            className={`block h-full transition-[width] duration-500 ${fill}`}
            style={{ width: `${Math.round((i < video.step ? 1 : i === video.step ? stepShare(video) : 0) * 100)}%` }}
          />
        </span>
      ))}
    </span>
  );
}
