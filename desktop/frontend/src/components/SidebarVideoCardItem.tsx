import type { MakingVideo } from "../makingVideos";
import { videoWords } from "../sidebarVideo";
import { ANSWER_VIDEO_STEPS } from "../conversation/answerVideo";
import { VideoSteps } from "./VideoSteps";

interface SidebarVideoCardItemProps {
  video: MakingVideo;
  now: number;
  /** One of several: its clock sits beside its time. */
  compact: boolean;
  onOpen: (video: MakingVideo) => void;
}

const BAR: Record<MakingVideo["stage"], string> = {
  making: "bg-[var(--accent-violet)]",
  ready: "bg-[var(--accent-blue)]",
  failed: "bg-[var(--accent-red)]",
};

/** One video on a mark's card, the time first. A click goes to the video. */
export function SidebarVideoCardItem({ video, now, compact, onOpen }: SidebarVideoCardItemProps) {
  const { time, note, doing } = videoWords(video, now);
  // Why one failed can take more than the rest of a line.
  const reason = compact && video.stage === "failed" ? note : undefined;
  return (
    <button
      type="button"
      data-video-card={video.id}
      onClick={() => onOpen(video)}
      className={`flex w-full min-w-0 flex-col rounded-md text-left text-[11.5px] leading-4 tabular-nums text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--accent-cyan)]/60 ${
        compact ? "gap-1.5 px-2 py-2" : "gap-2 p-2"
      }`}
    >
      <span className={`flex min-w-0 max-w-full ${compact ? "w-full items-baseline justify-between gap-3" : "flex-col gap-0.5"}`}>
        <span
          className={`shrink-0 font-semibold text-[var(--text-primary)] ${compact ? "text-[13px]" : "text-[17px] leading-[22px]"}`}
        >
          {time}
        </span>
        {note && !reason && <span className={`text-[var(--text-muted)] ${compact ? "min-w-0 truncate" : "line-clamp-3"}`}>{note}</span>}
      </span>
      {video.title && <span className="max-w-full truncate">{video.title}</span>}
      <VideoSteps
        video={video.stage === "ready" ? { ...video, step: ANSWER_VIDEO_STEPS.length } : video}
        fill={BAR[video.stage]}
        className="w-full"
      />
      {(reason ?? doing) && <span className="line-clamp-2 text-[var(--text-muted)]">{reason ?? doing}</span>}
    </button>
  );
}
