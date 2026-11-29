import type { MouseEvent } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import type { ImageSteps } from "./useImageSteps";

// Shown while the pointer is over the image (the `stage` group), dimmed at
// the first and last image.
const ARROW =
  "absolute top-1/2 z-10 flex -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white opacity-0 backdrop-blur-md transition-opacity duration-150 hover:bg-black/75 focus-visible:opacity-100 group-hover/stage:opacity-100 disabled:cursor-default disabled:hover:bg-black/55 group-hover/stage:disabled:opacity-25";

interface ImageStepArrowsProps {
  steps: ImageSteps;
  // A minimized viewer is small, so its arrows are too.
  compact: boolean;
}

// A click leaves focus where it was, so ← → and Escape keep reaching the viewer
// after the button it landed on is replaced by the next image's.
const keepFocus = (e: MouseEvent) => e.preventDefault();

export function ImageStepArrows({ steps, compact }: ImageStepArrowsProps) {
  const size = compact ? "h-8 w-8 [&_svg]:h-4 [&_svg]:w-4" : "h-10 w-10 [&_svg]:h-5 [&_svg]:w-5";
  const arrows = [
    { label: "Previous image", shortcut: "←", to: steps.prev, Icon: ChevronLeftIcon, side: compact ? "left-2" : "left-3" },
    { label: "Next image", shortcut: "→", to: steps.next, Icon: ChevronRightIcon, side: compact ? "right-2" : "right-3" },
  ];
  return arrows.map(({ label, shortcut, to, Icon, side }) => (
    <button
      key={label}
      type="button"
      aria-label={label}
      title={`${label} (${shortcut})`}
      disabled={!to}
      onMouseDown={keepFocus}
      onClick={() => to && steps.go(to)}
      className={`${ARROW} ${size} ${side}`}
    >
      <Icon />
    </button>
  ));
}
