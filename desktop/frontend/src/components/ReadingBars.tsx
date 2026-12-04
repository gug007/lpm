import type { CSSProperties } from "react";

const REST = [0.45, 0.8, 0.55, 0.7];

// Where a reading aloud is heard from: bars that move while the voice speaks.
export function ReadingBars({ playing, className = "" }: { playing: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-playing={playing}
      className={`reading-bars flex h-3 w-3.5 shrink-0 items-end justify-center gap-[2px] ${className}`}
    >
      {REST.map((rest, i) => (
        <i key={i} className="block h-full w-[2px] rounded-full bg-current" style={{ "--rest": rest } as CSSProperties} />
      ))}
    </span>
  );
}
