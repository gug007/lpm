import type { RefObject } from "react";
import { useNow } from "../hooks/useNow";
import type { MakingVideo } from "../makingVideos";
import { byTurn } from "../sidebarVideo";
import { SidebarFloatCard } from "./SidebarFloatCard";
import { SidebarVideoCardItem } from "./SidebarVideoCardItem";

interface SidebarVideoCardProps {
  anchorRef: RefObject<HTMLElement | null>;
  videos: MakingVideo[];
  onOpen: (video: MakingVideo) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
}

const WIDTH = 232;
// Room for the time and the clock on one line.
const SEVERAL_WIDTH = 284;

/** What a video mark stands for, beside the sidebar while it's pointed at: how
 *  long is left, when that is and what it's doing, for each of its videos. */
export function SidebarVideoCard({ videos, onOpen, ...card }: SidebarVideoCardProps) {
  const now = useNow(videos.some((v) => v.stage === "making"));
  const several = videos.length > 1;
  return (
    <SidebarFloatCard
      {...card}
      beside="aside"
      width={several ? SEVERAL_WIDTH : WIDTH}
      measureKey={videos.map((v) => `${v.stage}${v.error ?? ""}`).join()}
      ariaLabel={several ? `${videos.length} videos` : "Video"}
      className="p-1"
    >
      <div className="flex max-h-[336px] flex-col gap-px overflow-y-auto">
        {byTurn(videos).map((video) => (
          <SidebarVideoCardItem key={video.id} video={video} now={now} compact={several} onOpen={onOpen} />
        ))}
      </div>
    </SidebarFloatCard>
  );
}
