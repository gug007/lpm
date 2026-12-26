import { memo } from "react";
import { ChevronRight } from "lucide-react";
import { useNow } from "../hooks/useNow";
import { sidebarVideos, type MakingVideo } from "../makingVideos";
import { openMakingVideo } from "../openMakingVideo";
import { openGalleryView } from "../store/gallery";
import { useProjectVideos } from "../store/makingVideos";
import { MARK_SLOT } from "./AgentStateIcon";
import { SidebarVideoLine } from "./SidebarVideoLine";
import { SIDEBAR_SUBROW_CLASS, stopPointer } from "./sidebarRowClass";

/** The videos being made for a project, under its row after its agents. */
export const SidebarVideoRows = memo(function SidebarVideoRows({
  projectName,
  indented,
}: {
  projectName: string;
  indented: boolean;
}) {
  const videos = useProjectVideos(projectName);
  return videos.length > 0 ? <Rows videos={videos} lead={indented ? "pl-[25px]" : "pl-2.5"} /> : null;
});

function Rows({ videos, lead }: { videos: MakingVideo[]; lead: string }) {
  const now = useNow(videos.some((v) => v.stage === "making"));
  const { shown, rest } = sidebarVideos(videos);
  const making = rest.every((v) => v.stage === "making");
  return (
    <div role="group" aria-label="Videos" className="flex flex-col">
      {shown.map((video) => (
        <SidebarVideoLine key={video.id} video={video} lead={lead} now={now} onOpen={openMakingVideo} />
      ))}
      {rest.length > 0 && (
        <button
          type="button"
          onClick={() => openGalleryView()}
          onPointerDown={stopPointer}
          className={`${SIDEBAR_SUBROW_CLASS} text-[11px] ${lead}`}
        >
          <span className={MARK_SLOT} />
          <span className="min-w-0 flex-1 truncate">{rest.length} more {making ? "being made" : "videos"}</span>
          <ChevronRight size={11} aria-hidden />
        </button>
      )}
    </div>
  );
}
