import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import { todoImageLabel } from "../../todoImages";
import { IMAGE_CHIP_CLASS, IMAGE_CHIP_THUMB_CLASS } from "../composerEditor";
import { ImageLightbox } from "../ImageLightbox";
import { ImagePreviewPopover } from "../ImagePreviewPopover";
import { TodoImageThumb } from "./TodoImageThumb";

interface TodoImageChipProps {
  path: string;
  index: number;
  // All of the to-do's images, for the full-size view to step through.
  paths: string[];
}

// The full-size view sits in a portal, but React still bubbles its clicks and
// keys up through the row: they're its own.
const own = (e: SyntheticEvent) => e.stopPropagation();

// An image in a to-do's title: hovering shows it bigger, and a click opens it
// full size instead of opening the to-do.
export function TodoImageChip({ path, index, paths }: TodoImageChipProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!anchor) return;
    const clear = () => setAnchor(null);
    window.addEventListener("scroll", clear, true);
    window.addEventListener("resize", clear);
    return () => {
      window.removeEventListener("scroll", clear, true);
      window.removeEventListener("resize", clear);
    };
  }, [anchor]);

  return (
    <>
      <span
        ref={ref}
        onMouseEnter={() => setAnchor(ref.current?.getBoundingClientRect() ?? null)}
        onMouseLeave={() => setAnchor(null)}
        onClick={(e) => {
          e.stopPropagation();
          setAnchor(null);
          setOpen(true);
        }}
        className={`mx-0.5 cursor-zoom-in transition-colors hover:bg-[#38bdf8]/30 ${IMAGE_CHIP_CLASS}`}
      >
        <span className={IMAGE_CHIP_THUMB_CLASS}>
          <TodoImageThumb key={path} path={path} />
        </span>
        {todoImageLabel(index)}
      </span>
      {anchor && !open && <ImagePreviewPopover path={path} anchor={anchor} />}
      {open && (
        <span onClick={own} onKeyDown={own} onPointerDown={own} onMouseDown={own}>
          <ImageLightbox paths={paths} start={Math.max(0, index - 1)} onClose={() => setOpen(false)} />
        </span>
      )}
    </>
  );
}
