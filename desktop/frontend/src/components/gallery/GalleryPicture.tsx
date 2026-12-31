import { useEffect, useRef, useState } from "react";
import { FITTED, moveBy, pictureStyle, zoomBy, zoomWheel, type FramePoint } from "../../gallery/pictureZoom";
import { createWheelZoomGate } from "../../wheelZoom";
import type { PictureZoom } from "./usePictureZoom";

const RADIUS = 8;
const CLOSER = 2.5;

// Where the pointer is in the picture's frame, which stays put as it zooms.
function pointIn(img: HTMLImageElement, e: { clientX: number; clientY: number }): FramePoint {
  const around = img.offsetParent?.getBoundingClientRect();
  return {
    x: (e.clientX - (around?.left ?? 0) - img.offsetLeft) / img.offsetWidth - 0.5,
    y: (e.clientY - (around?.top ?? 0) - img.offsetTop) / img.offsetHeight - 0.5,
  };
}

// The open image, fitted. A pinch or a scroll with ⌘ (Ctrl) zooms at the
// pointer, a double-click zooms in there and back, and a drag or a plain scroll
// moves a zoomed one.
export function GalleryPicture({
  src,
  alt,
  className,
  zoom: { view, change },
  onError,
  onSize,
}: {
  src: string;
  alt: string;
  className: string;
  zoom: PictureZoom;
  onError: () => void;
  onSize: (w: number, h: number) => void;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [dragging, setDragging] = useState(false);
  const zoomed = view.scale > 1;

  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    const zooms = createWheelZoomGate();
    const onWheel = (e: WheelEvent) => {
      if (zooms(e)) {
        e.preventDefault();
        const at = pointIn(img, e);
        change((v) => zoomWheel(v, e.deltaY, at));
      } else if (!e.ctrlKey && !e.metaKey) {
        change((v) => (v.scale > 1 ? moveBy(v, -e.deltaX / img.offsetWidth, -e.deltaY / img.offsetHeight) : v));
      }
    };
    img.addEventListener("wheel", onWheel, { passive: false });
    return () => img.removeEventListener("wheel", onWheel);
  }, [change]);

  return (
    <img
      ref={ref}
      src={src}
      alt={alt}
      draggable={false}
      onError={onError}
      onLoad={(e) => onSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
      onDoubleClick={(e) => {
        const at = pointIn(e.currentTarget, e);
        change((v) => (v.scale > 1 ? FITTED : zoomBy(v, CLOSER, at)));
      }}
      onPointerDown={(e) => {
        if (!zoomed || e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        const { offsetWidth, offsetHeight } = e.currentTarget;
        const [x, y] = [e.movementX / offsetWidth, e.movementY / offsetHeight];
        change((v) => moveBy(v, x, y));
      }}
      onLostPointerCapture={() => setDragging(false)}
      style={pictureStyle(view, RADIUS)}
      className={`${className} ${zoomed ? `touch-none ${dragging ? "cursor-grabbing" : "cursor-grab"}` : ""}`}
    />
  );
}
