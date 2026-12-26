import { Video } from "lucide-react";
import type { MakingVideo } from "../../makingVideos";
import { VideoProgressLine } from "../VideoProgressLine";
import { VideoSteps } from "../VideoSteps";
import { GALLERY_BADGE } from "./galleryBadge";

interface GalleryMakingTileProps {
  video: MakingVideo;
  // A picture of it so far, once there is one.
  still: string | null;
  project: string | null;
  // To the tab it's made from; absent once that is closed.
  onOpen?: () => void;
}

export function GalleryMakingTile({ video, still, project, onOpen }: GalleryMakingTileProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!onOpen}
      title={onOpen ? "Open its tab" : undefined}
      className="flex min-w-0 max-w-[340px] flex-col gap-2 rounded-lg p-0 text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] enabled:cursor-pointer"
    >
      <span className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-[color-mix(in_srgb,var(--accent-violet)_12%,transparent)] text-[var(--accent-violet-text)]">
        {still ? (
          <img src={still} alt="" decoding="async" draggable={false} className="h-full w-full object-cover" />
        ) : (
          <Video size={22} strokeWidth={1.75} aria-hidden />
        )}
        <span className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-[var(--border)]" />
        {project && (
          <span className={`${GALLERY_BADGE} left-1.5 top-1.5 max-w-[calc(100%-12px)] truncate`}>{project}</span>
        )}
      </span>
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">{video.title}</span>
        <VideoSteps video={video} />
        <VideoProgressLine video={video} brief className="text-[11.5px]" />
      </span>
    </button>
  );
}
