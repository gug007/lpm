import { useState } from "react";
import { useGallerySrc } from "../gallery/useGallerySrc";
import { ImageIcon } from "../icons";

interface TodoImageThumbProps {
  path: string;
  iconSize?: number;
}

// One of a to-do's images, streamed from disk the way the Gallery's are: the
// glyph until it loads, and for one that's gone or won't show.
export function TodoImageThumb({ path, iconSize = 12 }: TodoImageThumbProps) {
  const src = useGallerySrc()(path);
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <span className="flex h-full w-full items-center justify-center text-[var(--text-muted)]">
        <ImageIcon size={iconSize} />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      draggable={false}
      onError={() => setBroken(true)}
      className="h-full w-full object-cover"
    />
  );
}
