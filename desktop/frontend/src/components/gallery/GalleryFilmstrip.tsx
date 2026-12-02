import { memo, useEffect, useRef } from "react";
import { Play } from "lucide-react";
import { itemAspect, itemLabel, thumbPath, type GalleryItem } from "../../gallery/galleryModel";

interface GalleryFilmstripProps {
  items: GalleryItem[];
  current: string;
  src: (path: string | null) => string | null;
  onPick: (path: string) => void;
}

const STRIP_PX = 40;

export const GalleryFilmstrip = memo(function GalleryFilmstrip({ items, current, src, onPick }: GalleryFilmstripProps) {
  const stripRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    stripRef.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [current]);

  if (items.length < 2) return null;
  return (
    <div ref={stripRef} className="flex shrink-0 overflow-x-auto px-4 pb-4 pt-3.5">
      <div className="mx-auto flex gap-1.5">
        {items.map((item) => {
          const on = item.path === current;
          const thumb = src(thumbPath(item));
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => onPick(item.path)}
              aria-label={itemLabel(item)}
              aria-current={on}
              className={`relative shrink-0 overflow-hidden rounded-[5px] bg-[#1f1f1f] transition-opacity ${
                on ? "opacity-100 ring-2 ring-white" : "opacity-50 hover:opacity-90"
              }`}
              style={{ width: Math.round(itemAspect(item) * STRIP_PX), height: STRIP_PX }}
            >
              {thumb && <img src={thumb} alt="" loading="lazy" draggable={false} className="h-full w-full object-cover" />}
              {item.kind === "video" && (
                <span className="absolute bottom-[3px] right-[3px] flex h-3.5 w-3.5 items-center justify-center rounded bg-[rgba(20,20,20,0.72)] text-white">
                  <Play size={7} fill="currentColor" strokeWidth={0} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
});
