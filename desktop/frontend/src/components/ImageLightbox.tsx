import { useState } from "react";
import { Modal } from "./ui/Modal";
import { useImageDataUrl } from "./imageDataUrl";
import { XIcon } from "./icons";
import { useEventListener } from "../hooks/useEventListener";
import { ImageStepArrows } from "./ImageStepArrows";
import type { ImageSteps } from "./useImageSteps";
import { arrowStep } from "../keys";

interface ImageLightboxProps {
  // Every image in the composer, in chip order; ← and → step through them.
  paths: string[];
  start: number;
  onClose: () => void;
  // Peer slug when the file lives on a paired host rather than this machine.
  slug?: string | null;
}

// Full-window view of a composer image, opened by clicking its chip. Backdrop
// click and Escape close it (handled by Modal); the chip's small hover popover
// stays for at-a-glance peeking. Each chip already read its image for its
// thumbnail, so stepping is served from the same cache.
export function ImageLightbox({ paths, start, onClose, slug }: ImageLightboxProps) {
  const [at, setAt] = useState(start);
  const { url, failed } = useImageDataUrl(paths[at], slug);
  const steps: ImageSteps | null =
    paths.length > 1
      ? {
          position: at + 1,
          total: paths.length,
          prev: paths[at - 1] ?? null,
          next: paths[at + 1] ?? null,
          go: (to) => setAt(paths.indexOf(to)),
        }
      : null;

  // Capture phase on window, ahead of the composer's handler that swallows
  // every key while this is open.
  useEventListener(
    "keydown",
    (e) => {
      const step = arrowStep(e);
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      if (paths[at + step] !== undefined) setAt(at + step);
    },
    window,
    steps !== null,
    true,
  );

  return (
    <Modal
      open
      onClose={onClose}
      zIndexClassName="z-[9999]"
      backdropClassName="bg-black/80"
      containerClassName="p-6"
      contentClassName="group/stage flex max-h-full max-w-full items-center justify-center"
    >
      {url && !failed ? (
        <img
          src={url}
          alt=""
          className="max-h-[90vh] max-w-[90vw] rounded-lg object-contain shadow-2xl ring-1 ring-white/10"
        />
      ) : (
        <div className="flex h-32 w-48 items-center justify-center rounded-lg bg-[var(--bg-secondary)] px-3 text-center text-sm text-[var(--text-muted)]">
          {failed ? "Preview unavailable" : "Loading…"}
        </div>
      )}
      {steps && (
        <>
          <ImageStepArrows steps={steps} compact={false} />
          <div className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-1 text-xs tabular-nums text-white">
            {steps.position} / {steps.total}
          </div>
        </>
      )}
      <button
        type="button"
        onClick={onClose}
        title="Close"
        aria-label="Close"
        className="absolute right-2 top-2 rounded-md bg-black/60 p-1.5 text-white transition-colors hover:bg-black/80"
      >
        <XIcon />
      </button>
    </Modal>
  );
}
