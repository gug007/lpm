const BADGE =
  "absolute flex items-center rounded-full bg-gray-900/85 text-white shadow-lg ring-1 ring-white/20 transition-transform duration-150 group-hover:scale-105 group-active:scale-95";

// YouTube's thumbnails are title cards: the title down the left or across the
// top, the app window on the right. There the button sits over the window, so
// it never covers the title. Over a plain frame it keeps to the corner.
export function PlayBadge({ overTitleCard }: { overTitleCard: boolean }) {
  const icon = (size: string) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`${size} fill-current`}>
      <path d="M8 5.5v13l11-6.5z" />
    </svg>
  );

  if (overTitleCard) {
    return (
      <span
        className={`${BADGE} right-[22%] top-1/2 h-12 w-12 -translate-y-1/2 translate-x-1/2 justify-center sm:h-14 sm:w-14`}
      >
        {icon("ml-0.5 h-6 w-6")}
        <span className="sr-only">Play</span>
      </span>
    );
  }

  return (
    <span
      className={`${BADGE} bottom-4 left-4 gap-2 py-2 pl-3 pr-4 text-[13px] font-medium`}
    >
      {icon("h-4 w-4")}
      Play
    </span>
  );
}
