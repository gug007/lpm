import { PlayGlyph } from "./play-glyph";

const BADGE =
  "absolute flex items-center rounded-full bg-gray-900/85 text-white shadow-lg ring-1 ring-white/20 transition-transform duration-150 group-hover:scale-105 group-active:scale-95";

// YouTube's thumbnails are title cards: the title down the left or across the
// top, the app window on the right. There the button sits over the window, so
// it never covers the title. Over a plain frame it keeps to the corner, and so
// does the small badge with the length, for a list where the pictures matter.
export function PlayBadge({
  overTitleCard,
  length,
}: {
  overTitleCard: boolean;
  length?: string;
}) {
  if (length) {
    return (
      <span className="absolute right-2.5 bottom-2.5 flex items-center gap-1.5 rounded-lg bg-gray-900/90 py-1.5 pr-2.5 pl-2 text-[13px] leading-none font-semibold text-white tabular-nums ring-1 ring-white/15 transition-colors duration-150 group-hover:bg-black">
        <PlayGlyph className="h-3.5 w-3.5" />
        <span className="sr-only">Play </span>
        {length}
      </span>
    );
  }

  if (overTitleCard) {
    return (
      <span
        className={`${BADGE} right-[22%] top-1/2 h-12 w-12 -translate-y-1/2 translate-x-1/2 justify-center sm:h-14 sm:w-14`}
      >
        <PlayGlyph className="ml-0.5 h-6 w-6" />
        <span className="sr-only">Play</span>
      </span>
    );
  }

  return (
    <span
      className={`${BADGE} bottom-4 left-4 gap-2 py-2 pl-3 pr-4 text-[13px] font-medium`}
    >
      <PlayGlyph className="h-4 w-4" />
      Play
    </span>
  );
}
