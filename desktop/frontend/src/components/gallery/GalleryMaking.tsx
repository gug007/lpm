import type { MakingVideo } from "../../makingVideos";
import { openMakingVideo } from "../../openMakingVideo";
import { GalleryMakingTile } from "./GalleryMakingTile";

interface GalleryMakingProps {
  videos: MakingVideo[];
  src: (path: string | null) => string | null;
  // Names each tile's project, when tiles from every project share the page.
  projectName: ((project: string) => string) | null;
}

// The videos on their way, above what's already made.
export function GalleryMaking({ videos, src, projectName }: GalleryMakingProps) {
  return (
    <section className="mb-[22px] flex flex-col gap-2">
      <h2 className="flex items-baseline gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
        Being made
        <span className="font-normal tabular-nums text-[var(--text-muted)]">{videos.length}</span>
      </h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
        {videos.map((video) => (
          <GalleryMakingTile
            key={video.id}
            video={video}
            still={src(video.still ?? null)}
            project={projectName && projectName(video.project)}
            onOpen={video.terminalId ? () => openMakingVideo(video, "tab") : undefined}
          />
        ))}
      </div>
    </section>
  );
}
