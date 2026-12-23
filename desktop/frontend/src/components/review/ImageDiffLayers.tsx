import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { Size } from "../imageFit";
import { imageUrl, type ShownVersion } from "./changedImage";
import { ImageDiffCaption } from "./ImageDiffCaption";
import { layerSizes, naturalSize, swipeAt } from "./imageLayers";

interface ImageDiffLayersProps {
  before: ShownVersion;
  after: ShownVersion;
  way: "swipe" | "fade";
  /** One of the two can't be drawn, so there is nothing to lay over the other. */
  onUndrawable: () => void;
}

const LAYER = "pointer-events-none absolute inset-0 flex items-center justify-center";
const PICTURE = "image-alpha-grid block max-w-none select-none";

function layerStyles(way: "swipe" | "fade", at: number): { before: CSSProperties; after: CSSProperties } {
  if (way === "swipe") {
    return { before: { clipPath: `inset(0 ${100 - at}% 0 0)` }, after: { clipPath: `inset(0 0 0 ${at}%)` } };
  }
  // Added up, two half-faded layers are as solid as one whole.
  return { before: { opacity: 1 - at / 100 }, after: { opacity: at / 100, mixBlendMode: "plus-lighter" } };
}

/** The old picture and the new in one place: a line to drag across them, or a
 *  slider from one to the other. */
export function ImageDiffLayers({ before, after, way, onUndrawable }: ImageDiffLayersProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Size>({ w: 0, h: 0 });
  const [at, setAt] = useState(50);
  const [natural, setNatural] = useState<{ before: Size | null; after: Size | null }>({ before: null, after: null });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Megabytes each, so not joined again at every step of a drag.
  const src = { before: useMemo(() => imageUrl(before), [before]), after: useMemo(() => imageUrl(after), [after]) };
  const sizes = layerSizes(natural.before, natural.after, box);
  const styles = layerStyles(way, at);
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (way === "swipe" && e.buttons & 1) setAt(swipeAt(e.clientX, e.currentTarget.getBoundingClientRect()));
  };
  const layer = (side: "before" | "after") => (
    <div className={LAYER} style={styles[side]}>
      <img
        src={src[side]}
        alt={side === "before" ? "Before" : "After"}
        draggable={false}
        decoding="async"
        onLoad={(e) => {
          const size = naturalSize(e.currentTarget);
          setNatural((was) => ({ ...was, [side]: size }));
        }}
        onError={onUndrawable}
        style={{ width: sizes[side].w, height: sizes[side].h }}
        className={PICTURE}
      />
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div ref={boxRef} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div
          onPointerDown={(e) => {
            if (way !== "swipe" || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag(e);
          }}
          onPointerMove={drag}
          style={{ width: sizes.stage.w, height: sizes.stage.h }}
          className={`relative isolate overflow-hidden rounded-md ring-1 ring-[var(--border)] ${way === "swipe" ? "cursor-ew-resize touch-none" : ""}`}
        >
          {layer("before")}
          {layer("after")}
          {way === "swipe" && (
            <div
              aria-hidden="true"
              style={{ left: `${at}%` }}
              className="pointer-events-none absolute inset-y-0 -ml-px w-0.5 bg-[var(--accent-blue)] shadow-[0_0_0_1px_rgba(0,0,0,0.25)]"
            />
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-center gap-3">
        <span className="flex min-w-0 flex-1 justify-end">
          <ImageDiffCaption label="Before" tone="before" natural={natural.before} bytes={before.size} />
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={at}
          onChange={(e) => setAt(Number(e.target.value))}
          aria-label={way === "swipe" ? "Where the old picture ends and the new begins" : "From the old picture to the new"}
          className="h-1.5 w-40 shrink-0 cursor-pointer accent-[var(--accent-blue)]"
        />
        <span className="flex min-w-0 flex-1">
          <ImageDiffCaption label="After" tone="after" natural={natural.after} bytes={after.size} />
        </span>
      </div>
    </div>
  );
}
