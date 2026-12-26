import { memo, useCallback, useState } from "react";
import { itemAspect, thumbPath, type GalleryItem, type GallerySection } from "../../gallery/galleryModel";
import { GalleryTile } from "./GalleryTile";

interface GalleryGridProps {
  sections: GallerySection[];
  src: (path: string | null) => string | null;
  // Names each tile's project, when tiles from every project share the page.
  projectName: ((project: string) => string) | null;
  onOpen: (path: string) => void;
  onMenu: (item: GalleryItem, at: { x: number; y: number }) => void;
}

// Memoized: the page around it is drawn again as the videos being made move on.
export const GalleryGrid = memo(function GalleryGrid({ sections, src, projectName, onOpen, onMenu }: GalleryGridProps) {
  // Shapes the log doesn't record, once each picture has loaded.
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const onMeasured = useCallback(
    (path: string, ratio: number) =>
      setMeasured((prev) => (Math.abs((prev[path] ?? 0) - ratio) < 0.01 ? prev : { ...prev, [path]: ratio })),
    [],
  );

  return (
    <div className="flex flex-col gap-[22px]">
      {sections.map((section) => (
        <section key={section.key} className="flex flex-col gap-2">
          <h2 className="flex items-baseline gap-1.5 text-[12px] font-semibold text-[var(--text-primary)]">
            {section.title}
            <span className="font-normal tabular-nums text-[var(--text-muted)]">{section.items.length}</span>
          </h2>
          <div className="flex flex-wrap gap-2">
            {section.items.map((item) => {
              const thumb = src(thumbPath(item));
              return (
                <GalleryTile
                  key={item.path}
                  item={item}
                  thumb={thumb}
                  frame={!thumb && item.kind === "video" ? src(item.path) : null}
                  ratio={itemAspect(item, measured[item.path])}
                  project={projectName && item.project ? projectName(item.project) : null}
                  onOpen={onOpen}
                  onMenu={onMenu}
                  onMeasured={onMeasured}
                />
              );
            })}
            <span aria-hidden="true" className="h-0" style={{ flex: "1000 1 0px" }} />
          </div>
        </section>
      ))}
    </div>
  );
});
