import { memo, type SyntheticEvent } from "react";
import { Check, Play } from "lucide-react";
import { itemLabel, type GalleryItem } from "../../gallery/galleryModel";
import { formatDuration } from "../mediaPreview";
import { GALLERY_BADGE as BADGE } from "./galleryBadge";

// How tall a row of tiles starts before it stretches to fill the width.
const ROW_PX = 168;

interface GalleryTileProps {
  item: GalleryItem;
  // The picture it shows: the image, or a video's thumbnail.
  thumb: string | null;
  ratio: number;
  // The project's name, on tiles that show every project's work.
  project: string | null;
  ticked: boolean;
  // Something is ticked, so a click ticks too.
  picking: boolean;
  onTick: (path: string, range: boolean) => void;
  onOpen: (path: string) => void;
  onMenu: (item: GalleryItem, at: { x: number; y: number }) => void;
  onMeasured: (path: string, ratio: number) => void;
}

// One justified tile: it grows with its shape, so every tile in a row is as
// tall as the others. Pointed at, it offers a tick to pick it with others.
export const GalleryTile = memo(function GalleryTile({
  item,
  thumb,
  ratio,
  project,
  ticked,
  picking,
  onTick,
  onOpen,
  onMenu,
  onMeasured,
}: GalleryTileProps) {
  const label = itemLabel(item);
  // Each new shape lays the whole grid out again, so one it already has is left be.
  const onImg = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
    if (w > 0 && h > 0 && Math.abs(w / h - ratio) >= 0.01) onMeasured(item.path, w / h);
  };

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(item, { x: e.clientX, y: e.clientY });
      }}
      className="group/tile relative min-w-0"
      style={{
        flex: `${ratio} ${ratio} ${ratio * ROW_PX}px`,
        maxWidth: `${ratio * ROW_PX * 2}px`,
        aspectRatio: String(ratio),
      }}
    >
      <button
        type="button"
        onClick={(e) => (picking || e.shiftKey ? onTick(item.path, e.shiftKey) : onOpen(item.path))}
        title={item.prompt || label}
        aria-label={picking ? `Pick ${label}` : `${item.kind === "video" ? "Play video" : "Open image"} ${label}`}
        aria-pressed={picking ? ticked : undefined}
        className="absolute inset-0 block overflow-hidden rounded-lg bg-[var(--bg-secondary)] text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
      >
        {thumb && (
          <img
            src={thumb}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={onImg}
            className="h-full w-full object-cover transition-transform duration-200 group-hover/tile:scale-[1.03]"
          />
        )}
        <span
          className={`pointer-events-none absolute inset-0 rounded-lg ring-inset ${ticked ? "ring-2 ring-[var(--accent-blue)]" : "ring-1 ring-[var(--border)]"}`}
        />
        {project && (
          <span
            className={`${BADGE} left-1.5 top-1.5 truncate group-hover/tile:max-w-[calc(100%-42px)] group-has-[:focus-visible]/tile:max-w-[calc(100%-42px)] ${
              ticked ? "max-w-[calc(100%-42px)]" : "max-w-[calc(100%-12px)]"
            }`}
          >
            {project}
          </span>
        )}
        {item.kind === "video" && (
          <span className={`${BADGE} bottom-1.5 right-1.5 flex items-center gap-1 font-semibold tabular-nums`}>
            <Play size={8} fill="currentColor" strokeWidth={0} />
            {formatDuration(item.duration ?? 0)}
          </span>
        )}
        <span
          className={`${BADGE} bottom-1.5 left-1.5 max-w-[calc(100%-70px)] truncate font-mono text-[10px] opacity-0 transition-opacity group-hover/tile:opacity-100 group-has-[:focus-visible]/tile:opacity-100`}
        >
          {label}
        </span>
      </button>
      <button
        type="button"
        role="checkbox"
        aria-checked={ticked}
        aria-label={`Pick ${label}`}
        title="Pick (Shift for a range)"
        onClick={(e) => onTick(item.path, e.shiftKey)}
        className={`absolute right-[7px] top-[7px] flex size-5 items-center justify-center rounded-md outline-none transition-opacity focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] focus-visible:ring-offset-1 group-hover/tile:opacity-100 group-has-[:focus-visible]/tile:opacity-100 ${
          ticked ? "bg-[var(--accent-blue)] text-white" : "bg-black/45 text-white/70 opacity-0 ring-1 ring-inset ring-white/70 hover:bg-black/65 hover:text-white"
        }`}
      >
        <Check size={13} strokeWidth={2.6} />
      </button>
    </div>
  );
});
