import { useState } from "react";
import { Play } from "lucide-react";

// A video before it plays: the still explaincast kept, a Play button, its length.
export function MediaVideoPoster({
  name,
  poster,
  length,
  onPlay,
}: {
  name: string;
  poster: string | null;
  length: string;
  onPlay: () => void;
}) {
  const [shown, setShown] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Play ${name}`}
      onClick={onPlay}
      className="group/poster absolute inset-0 flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent-blue)]"
    >
      {poster && (
        <img
          src={poster}
          alt=""
          draggable={false}
          onLoad={() => setShown(true)}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`}
        />
      )}
      <span className="relative flex h-[60px] w-[60px] items-center justify-center rounded-full bg-white text-black shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-transform group-hover/poster:scale-105">
        <Play size={24} fill="currentColor" className="ml-1" />
      </span>
      {length && (
        <span className="absolute bottom-2.5 right-2.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[11.5px] tabular-nums text-white">
          {length}
        </span>
      )}
    </button>
  );
}
