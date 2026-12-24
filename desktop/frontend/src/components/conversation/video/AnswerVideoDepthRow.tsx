import { Check, Play } from "lucide-react";

// One depth in the Video card, as a menu row: a check on the last one picked,
// its length, and ▶ under the pointer, since a click starts the video.
export function AnswerVideoDepthRow({
  name,
  length,
  on,
  onPick,
}: {
  name: string;
  length: string;
  on: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${name}, ${length}`}
      onClick={onPick}
      className="group/depth flex h-8 w-full items-center gap-2 rounded-md px-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
    >
      <span className="flex w-3.5 shrink-0 justify-center text-[var(--accent-violet)]">
        {on && <Check size={14} strokeWidth={2.5} aria-hidden />}
      </span>
      <span className="min-w-0 flex-1 truncate text-[13px]">{name}</span>
      <span className="shrink-0 text-[12px] text-[var(--text-muted)]">{length}</span>
      <Play
        size={10}
        fill="currentColor"
        aria-hidden
        className="shrink-0 opacity-0 transition-opacity group-hover/depth:opacity-100 group-focus-visible/depth:opacity-100"
      />
    </button>
  );
}
