import { useState } from "react";
import type { GenerateSource } from "../generate";
import { useGallerySrc } from "./gallery/useGallerySrc";
import { ImageLightbox } from "./ImageLightbox";

// The image a request changes, small; a click opens it large. Nothing is shown
// for one that can't be read: its name is in the line beside it.
export function GenerateSourceThumb({ source, small = false }: { source: GenerateSource; small?: boolean }) {
  const src = useGallerySrc()(source.path);
  const [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(false);
  if (broken) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open ${source.shown}`}
        className={`shrink-0 cursor-zoom-in overflow-hidden rounded-[7px] bg-[var(--bg-active)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-blue)] ${
          small ? "h-9 w-9" : "h-16 w-16"
        }`}
      >
        {src && (
          <img
            src={src}
            alt=""
            draggable={false}
            onError={() => setBroken(true)}
            className="h-full w-full object-cover"
          />
        )}
      </button>
      {open && <ImageLightbox paths={[source.path]} start={0} onClose={() => setOpen(false)} />}
    </>
  );
}
