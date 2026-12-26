import { Check, TriangleAlert, Video } from "lucide-react";
import type { MakingVideo } from "../makingVideos";
import { doingLabel, progressDetail, progressTag, videoShare } from "../videoProgress";
import { MARK_SLOT } from "./AgentStateIcon";
import { ProgressRing } from "./conversation/ProgressRing";
import { formatDuration } from "./mediaPreview";
import { SIDEBAR_SUBROW_CLASS, stopPointer } from "./sidebarRowClass";

interface SidebarVideoLineProps {
  video: MakingVideo;
  lead: string;
  now: number;
  onOpen: (video: MakingVideo) => void;
}

const TINT: Record<MakingVideo["stage"], string> = {
  making: "",
  ready: "text-[var(--accent-blue-text)]",
  failed: "text-[var(--accent-red-text)]",
};

function tooltip(video: MakingVideo, now: number): string {
  if (video.stage === "failed") return `The video didn’t finish${video.error ? ` — ${video.error}` : ""}`;
  if (video.stage === "ready") return "The video is ready";
  return `Making a video — ${doingLabel(video)} · ${progressDetail(video, now)}`;
}

/** One video under a project: how far it is and when it's ready, then that it
 *  is, or that it came to nothing, until it's opened. */
export function SidebarVideoLine({ video, lead, now, onOpen }: SidebarVideoLineProps) {
  const { stage } = video;
  const begun = video.step > 0;
  return (
    <button
      type="button"
      onClick={() => onOpen(video)}
      onPointerDown={stopPointer}
      title={`${video.title}\n${tooltip(video, now)}`}
      className={`${SIDEBAR_SUBROW_CLASS} text-[12px] ${lead}`}
    >
      <span className={`${MARK_SLOT} flex items-center justify-center ${TINT[stage] || "text-[var(--accent-violet-text)]"}`}>
        {stage === "failed" ? (
          <TriangleAlert size={12} aria-hidden />
        ) : stage === "making" && begun ? (
          <ProgressRing share={videoShare(video)} />
        ) : (
          <Video size={13} aria-hidden />
        )}
      </span>
      <span className={`min-w-0 flex-1 truncate ${TINT[stage]}`}>{video.title}</span>
      <span className="flex shrink-0 items-center gap-1 text-[10.5px] tabular-nums text-[var(--text-muted)]">
        {stage === "making" && progressTag(video, now)}
        {stage === "failed" && "didn’t finish"}
        {stage === "ready" && (
          <>
            <Check size={11} aria-label="Ready" className="text-[var(--accent-blue-text)]" />
            {formatDuration(video.duration ?? 0)}
          </>
        )}
      </span>
    </button>
  );
}
