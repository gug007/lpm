import { useRef, type MouseEvent } from "react";
import { Play, TriangleAlert } from "lucide-react";
import { useVideoCardPopup } from "../hooks/useVideoCardPopup";
import type { MakingVideo } from "../makingVideos";
import { openMakingVideo } from "../openMakingVideo";
import { byTurn, VIDEO_TINT, videoState } from "../sidebarVideo";
import { videoShare } from "../videoProgress";
import { ProgressRing } from "./conversation/ProgressRing";
import { SidebarVideoCard } from "./SidebarVideoCard";
import { SidebarVideoTag } from "./SidebarVideoTag";
import { stopPointer } from "./sidebarRowClass";

interface SidebarVideoMarkProps {
  videos: MakingVideo[];
  /** Says beside the mark what a row's end would, as part of the same target. */
  tagged?: boolean;
  onContextMenu?: (e: MouseEvent) => void;
}

/** The videos a tab or a project is making, as one mark: a ring that fills as
 *  the next one gets there, a play mark once one is ready, a red one when it
 *  came to nothing. A card on hover says how long each has left; a click goes
 *  to the one the mark stands for. */
export function SidebarVideoMark({ videos, tagged = false, onContextMenu }: SidebarVideoMarkProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const popup = useVideoCardPopup(ref);
  const [video] = byTurn(videos);
  const open = (one: MakingVideo) => {
    popup.hide();
    openMakingVideo(one);
  };
  return (
    <>
      <button
        ref={ref}
        type="button"
        data-video-mark={video.stage}
        onClick={(e) => {
          e.stopPropagation();
          open(video);
        }}
        onContextMenu={onContextMenu}
        onPointerDown={stopPointer}
        {...popup.trigger}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && popup.show()}
        onBlur={popup.trigger.onPointerLeave}
        aria-label={videos.map((v) => `${v.title}: ${videoState(v)}`).join(", ")}
        aria-haspopup="dialog"
        aria-expanded={popup.open}
        className={`pointer-events-auto -mx-[3px] flex h-5 shrink-0 items-center rounded-md outline-none hover:bg-[var(--bg-active)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60 aria-expanded:bg-[var(--bg-active)] ${
          tagged ? "gap-1.5 px-1" : "w-5 justify-center"
        } ${VIDEO_TINT[video.stage]}`}
      >
        {video.stage === "making" ? (
          <ProgressRing share={videoShare(video)} />
        ) : video.stage === "ready" ? (
          <Play size={11} fill="currentColor" strokeWidth={0} aria-hidden />
        ) : (
          <TriangleAlert size={12} aria-hidden />
        )}
        {tagged && <SidebarVideoTag videos={videos} />}
      </button>
      {popup.open && (
        <SidebarVideoCard
          anchorRef={ref}
          videos={videos}
          onOpen={open}
          onPointerEnter={popup.panel.onPointerEnter}
          onPointerLeave={popup.panel.onPointerLeave}
          onClose={popup.hide}
        />
      )}
    </>
  );
}
