import { useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCopyKey } from "../../hooks/useCopyKey";
import { useIsFullscreen } from "../../hooks/useIsFullscreen";
import { useViewerArrows } from "../../hooks/useViewerArrows";
import { itemLabel, type GalleryItem } from "../../gallery/galleryModel";
import { trashGalleryItem } from "../../gallery/galleryTrash";
import { windowButtonsInset } from "../collapsedInset";
import { mentionTarget } from "../files/mentionInAgent";
import { useMediaPreview } from "../mediaPreview";
import { useVideoHabits } from "../useVideoHabits";
import { Modal } from "../ui/Modal";
import { copyPicture, mentionHint, mentionInPrompt } from "./galleryActions";
import { GalleryDetails } from "./GalleryDetails";
import { GalleryFilmstrip } from "./GalleryFilmstrip";
import { GalleryStage } from "./GalleryStage";
import { GalleryZoom } from "./GalleryZoom";
import { usePictureZoom } from "./usePictureZoom";

// The viewer is dark whatever the theme, like a photo app's.
const BUTTON =
  "flex items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-white/10";

interface GalleryViewerProps {
  items: GalleryItem[];
  path: string;
  // The scope it was opened from, beside the file's name.
  where: string;
  src: (path: string | null) => string | null;
  projectName: (project: string) => string;
  // Where a file no request explains goes into a message box.
  fallbackProject: string | null;
  onPick: (path: string) => void;
  onClose: () => void;
}

export function GalleryViewer({ items, path, where, src, projectName, fallbackProject, onPick, onClose }: GalleryViewerProps) {
  const index = items.findIndex((i) => i.path === path);
  const item = index >= 0 ? items[index] : null;
  const video = useMediaPreview(path, item?.kind === "video" ? "video" : null);
  const isFullscreen = useIsFullscreen();
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  useVideoHabits(videoEl);
  const [loaded, setLoaded] = useState<{ path: string; w: number; h: number } | null>(null);

  const step = (by: -1 | 1) => {
    const next = items[index + by];
    if (next) onPick(next.path);
  };
  useViewerArrows(step, item !== null);
  const zoom = usePictureZoom(path);
  const image = item?.kind === "image" ? src(item.path) : null;
  useCopyKey(() => image && void copyPicture(image), image !== null);

  if (!item) return null;

  const size =
    item.width && item.height
      ? { w: item.width, h: item.height }
      : item.kind === "video"
        ? video.size
        : loaded?.path === path
          ? loaded
          : null;
  const project = item.project || fallbackProject;
  const canMention = project !== null && mentionTarget(project) !== null;
  const hint = mentionHint(item, project, canMention, projectName);
  const trash = () => {
    const next = items[index + 1] ?? items[index - 1] ?? null;
    trashGalleryItem(item);
    if (next) onPick(next.path);
    else onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      zIndexClassName="z-[60]"
      backdropClassName="bg-black/90"
      contentClassName="flex h-full w-full overflow-hidden"
    >
      <div className="flex min-w-0 flex-1 flex-col bg-[rgba(10,10,10,0.95)] text-white">
        <div className={`flex items-center gap-2.5 py-3 pr-3.5 ${windowButtonsInset(isFullscreen)}`}>
          <button type="button" onClick={onClose} aria-label="Close" title="Close (Esc)" className={`${BUTTON} h-7 w-7 shrink-0`}>
            <X size={14} />
          </button>
          <span className="min-w-0 truncate text-[13px] font-medium">{itemLabel(item)}</span>
          <span className="shrink-0 whitespace-nowrap text-[12px] text-white/60">{where}</span>
          <span className="flex-1" />
          {item.kind === "image" && <GalleryZoom zoom={zoom} />}
          <span className="shrink-0 rounded-md bg-white/10 px-2 py-1 text-[12px] tabular-nums">
            {index + 1} / {items.length}
          </span>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-[68px] py-1">
          <button
            type="button"
            onClick={() => step(-1)}
            disabled={index === 0}
            aria-label="Previous"
            title="Previous (←)"
            className={`${BUTTON} absolute left-4 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full`}
          >
            <ChevronLeft size={18} />
          </button>
          <GalleryStage
            key={item.path}
            item={item}
            image={image}
            zoom={zoom}
            video={video}
            poster={src(item.poster)}
            captions={src(item.captions)}
            videoRef={setVideoEl}
            onImageSize={(w, h) => setLoaded(w > 0 && h > 0 ? { path, w, h } : null)}
          />
          <button
            type="button"
            onClick={() => step(1)}
            disabled={index === items.length - 1}
            aria-label="Next"
            title="Next (→)"
            className={`${BUTTON} absolute right-4 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full`}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <GalleryFilmstrip items={items} current={item.path} src={src} onPick={onPick} />
      </div>
      <GalleryDetails
        item={item}
        size={size ? `${size.w} × ${size.h}` : null}
        projectLabel={item.project ? projectName(item.project) : null}
        video={videoEl}
        captions={src(item.captions)}
        onCopyImage={image ? () => void copyPicture(image) : null}
        canMention={canMention}
        mentionHint={hint}
        onMention={() => {
          if (project && mentionInPrompt(item, project)) onClose();
        }}
        onTrash={trash}
      />
    </Modal>
  );
}
