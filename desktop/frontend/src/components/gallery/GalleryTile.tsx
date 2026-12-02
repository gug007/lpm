import { memo, type SyntheticEvent } from "react";
import { Play } from "lucide-react";
import { formatLength, itemLabel, type GalleryItem } from "../../gallery/galleryModel";
import { GALLERY_BADGE, GALLERY_ROW_PX } from "./galleryStyles";

interface GalleryTileProps {
  item: GalleryItem;
  src: string | null;
  poster: string | null;
  ratio: number;
  // The project's name, on tiles that show every project's work.
  project: string | null;
  onOpen: (item: GalleryItem) => void;
  onMeasured: (path: string, ratio: number) => void;
}

// One justified tile: it grows with its shape, so every tile in a row is as
// tall as the others.
export const GalleryTile = memo(function GalleryTile({
  item,
  src,
  poster,
  ratio,
  project,
  onOpen,
  onMeasured,
}: GalleryTileProps) {
  const label = itemLabel(item);
  const measure = (w: number, h: number) => {
    if (w > 0 && h > 0) onMeasured(item.path, w / h);
  };
  const onImg = (e: SyntheticEvent<HTMLImageElement>) =>
    measure(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight);
  const thumb = item.kind === "image" ? src : poster;

  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      title={item.prompt || label}
      aria-label={`${item.kind === "video" ? "Play video" : "Open image"} ${label}`}
      className="group/tile relative block min-w-0 overflow-hidden rounded-lg bg-[var(--bg-secondary)] text-left outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)]"
      style={{
        flex: `${ratio} ${ratio} ${ratio * GALLERY_ROW_PX}px`,
        maxWidth: `${ratio * GALLERY_ROW_PX * 2}px`,
        aspectRatio: String(ratio),
      }}
    >
      {thumb ? (
        <img
          src={thumb}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onLoad={onImg}
          className="h-full w-full object-cover transition-transform duration-200 group-hover/tile:scale-[1.03]"
        />
      ) : (
        item.kind === "video" &&
        src && (
          <video
            src={`${src}#t=0.5`}
            preload="metadata"
            muted
            playsInline
            tabIndex={-1}
            onLoadedMetadata={(e) => measure(e.currentTarget.videoWidth, e.currentTarget.videoHeight)}
            className="pointer-events-none h-full w-full object-cover"
          />
        )
      )}
      <span className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-[var(--border)]" />
      {project && <span className={`${GALLERY_BADGE} left-1.5 top-1.5 max-w-[calc(100%-12px)] truncate`}>{project}</span>}
      {item.kind === "video" && (
        <span className={`${GALLERY_BADGE} bottom-1.5 right-1.5 flex items-center gap-1 font-semibold tabular-nums`}>
          <Play size={8} fill="currentColor" strokeWidth={0} />
          {formatLength(item.duration)}
        </span>
      )}
      <span
        className={`${GALLERY_BADGE} bottom-1.5 left-1.5 max-w-[calc(100%-70px)] truncate font-mono text-[10px] opacity-0 transition-opacity group-hover/tile:opacity-100 group-focus-visible/tile:opacity-100`}
      >
        {label}
      </span>
    </button>
  );
});
