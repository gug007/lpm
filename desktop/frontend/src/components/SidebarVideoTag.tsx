import { useNow } from "../hooks/useNow";
import type { MakingVideo } from "../makingVideos";
import { videosTag } from "../sidebarVideo";

/** What a sidebar row ends with for the videos its mark stands for. */
export function SidebarVideoTag({ videos, className = "" }: { videos: MakingVideo[]; className?: string }) {
  const now = useNow(videos.some((v) => v.stage === "making"));
  return (
    <span
      data-video-tag=""
      className={`shrink-0 whitespace-nowrap text-right text-[10.5px] tabular-nums text-[var(--text-muted)] ${className}`}
    >
      {videosTag(videos, now)}
    </span>
  );
}
