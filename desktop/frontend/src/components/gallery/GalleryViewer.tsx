import { useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEventListener } from "../../hooks/useEventListener";
import { itemLabel, type GalleryItem } from "../../gallery/galleryModel";
import { arrowStep } from "../../keys";
import { basename } from "../../path";
import { mentionTarget } from "../files/mentionInAgent";
import { useMediaPreview } from "../mediaPreview";
import { Modal } from "../ui/Modal";
import { mentionInPrompt, trashGalleryItem } from "./galleryActions";
import { GalleryDetails } from "./GalleryDetails";
import { GalleryFilmstrip } from "./GalleryFilmstrip";
import { GalleryStage } from "./GalleryStage";

// The viewer is dark whatever the theme, like a photo app's.
const BUTTON =
  "flex items-center justify-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-30 disabled:hover:bg-white/10";

const TYPING = new Set(["INPUT", "TEXTAREA", "VIDEO"]);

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
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const [loaded, setLoaded] = useState<{ path: string; w: number; h: number } | null>(null);

  const step = (by: -1 | 1) => {
    const next = items[index + by];
    if (next) onPick(next.path);
  };
  // Capture phase, ahead of the terminal's own keys. A focused video keeps its
  // arrows for seeking.
  useEventListener(
    "keydown",
    (e) => {
      const by = arrowStep(e);
      if (!by || (e.target instanceof HTMLElement && TYPING.has(e.target.tagName))) return;
      e.preventDefault();
      e.stopPropagation();
      step(by);
    },
    window,
    item !== null,
    true,
  );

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
  const mentionHint = !project
    ? "Open a project to mention this file to its agent."
    : canMention
      ? `Adds @${basename(item.path)} to the agent’s message box in ${projectName(project)}.`
      : `Open a terminal in ${projectName(project)} to mention this file.`;
  const trash = async () => {
    const next = items[index + 1] ?? items[index - 1] ?? null;
    if (!(await trashGalleryItem(item))) return;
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
        <div className="flex items-center gap-2.5 px-3.5 py-3">
          <button type="button" onClick={onClose} aria-label="Close" title="Close (Esc)" className={`${BUTTON} h-7 w-7 shrink-0`}>
            <X size={14} />
          </button>
          <span className="min-w-0 truncate text-[13px] font-medium">{itemLabel(item)}</span>
          <span className="shrink-0 whitespace-nowrap text-[12px] text-white/60">{where}</span>
          <span className="flex-1" />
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
            image={item.kind === "image" ? src(item.path) : null}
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
        canMention={canMention}
        mentionHint={mentionHint}
        onMention={() => {
          if (project && mentionInPrompt(item, project)) onClose();
        }}
        onTrash={() => void trash()}
      />
    </Modal>
  );
}
