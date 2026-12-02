import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEventListener } from "../../hooks/useEventListener";
import { itemLabel, type GalleryItem } from "../../gallery/galleryModel";
import { arrowStep } from "../../keys";
import { mentionTarget } from "../files/mentionInAgent";
import { Modal } from "../ui/Modal";
import { mentionInPrompt, trashGalleryItem } from "./galleryActions";
import { GalleryDetails } from "./GalleryDetails";
import { GalleryFilmstrip } from "./GalleryFilmstrip";
import { GalleryStage } from "./GalleryStage";
import { VIEWER_BUTTON } from "./galleryStyles";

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
  // The file went into the message box of `project`'s agent.
  onMentioned?: (project: string) => void;
}

const TYPING = new Set(["INPUT", "TEXTAREA", "VIDEO"]);

export function GalleryViewer({
  items,
  path,
  where,
  src,
  projectName,
  fallbackProject,
  onPick,
  onClose,
  onMentioned,
}: GalleryViewerProps) {
  const index = items.findIndex((i) => i.path === path);
  const item = index >= 0 ? items[index] : null;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const [size, setSize] = useState<string | null>(null);

  useEffect(() => {
    setTime(0);
    setSize(null);
  }, [path]);
  useEffect(() => {
    if (!item) onClose();
  }, [item, onClose]);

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

  const project = item.project || fallbackProject;
  const canMention = project !== null && mentionTarget(project) !== null;
  const mentionBlocked = !project
    ? "Open a project to mention this file to its agent."
    : canMention
      ? null
      : `Open a terminal in ${projectName(project)} to mention this file.`;
  const seek = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    void video.play().catch(() => {});
  };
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
          <button type="button" onClick={onClose} aria-label="Close" title="Close (Esc)" className={`${VIEWER_BUTTON} h-7 w-7 shrink-0`}>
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
            className={`${VIEWER_BUTTON} absolute left-4 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full`}
          >
            <ChevronLeft size={18} />
          </button>
          <GalleryStage
            item={item}
            src={src(item.path)}
            poster={src(item.poster)}
            captions={src(item.captions)}
            videoRef={videoRef}
            onTime={setTime}
            onSize={(w, h) => setSize(w > 0 && h > 0 ? `${w} × ${h}` : null)}
          />
          <button
            type="button"
            onClick={() => step(1)}
            disabled={index === items.length - 1}
            aria-label="Next"
            title="Next (→)"
            className={`${VIEWER_BUTTON} absolute right-4 top-1/2 h-9 w-9 -translate-y-1/2 rounded-full`}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <GalleryFilmstrip items={items} current={item.path} src={src} onPick={onPick} />
      </div>
      <GalleryDetails
        item={item}
        size={item.width && item.height ? `${item.width} × ${item.height}` : size}
        projectLabel={item.project ? projectName(item.project) : null}
        time={time}
        onSeek={seek}
        mentionBlocked={mentionBlocked}
        mentionInto={project ? projectName(project) : null}
        onMention={() => {
          if (!project || !mentionInPrompt(item, project)) return;
          onMentioned?.(project);
          onClose();
        }}
        onTrash={() => void trash()}
      />
    </Modal>
  );
}
