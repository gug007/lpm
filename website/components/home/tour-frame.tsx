import Image from "next/image";
import { OVERVIEW_LESSON } from "./lesson-data";

// A frame of the tour with a play mark, so its button reads as a video. The
// negative margin keeps the button as tall as its text alone would make it.
export function TourFrame() {
  return (
    <span
      aria-hidden
      className="relative -my-1.5 mr-0.5 h-[34px] w-[58px] shrink-0 overflow-hidden rounded-lg bg-[#1a1a1a] ring-1 ring-black/10 dark:ring-white/15"
    >
      <Image
        src={OVERVIEW_LESSON.thumbnail}
        alt=""
        fill
        sizes="58px"
        className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.06]"
      />
      <span className="absolute inset-0 grid place-items-center bg-gray-900/20 transition-colors duration-200 group-hover:bg-gray-900/10">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-gray-900 shadow-sm">
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current">
            <path d="M8 5.5v13l11-6.5z" />
          </svg>
        </span>
      </span>
    </span>
  );
}
