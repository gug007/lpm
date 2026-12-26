import { useNow } from "../hooks/useNow";
import { doingLabel, progressDetail, type VideoInProgress } from "../videoProgress";

// "Rendering the video · 62% · about 2 min left". Only the step is read out as
// it changes, not each percent.
export function VideoProgressLine({
  video,
  brief,
  className = "",
}: {
  video: VideoInProgress;
  brief?: boolean;
  className?: string;
}) {
  const now = useNow(true);
  return (
    <span className={`truncate text-[var(--text-muted)] ${className}`}>
      <span role="status">{doingLabel(video)}</span>
      <span className="tabular-nums"> · {progressDetail(video, now, brief)}</span>
    </span>
  );
}
