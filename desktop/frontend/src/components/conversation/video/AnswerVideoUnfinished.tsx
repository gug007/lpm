import { DismissVideoButton } from "./DismissVideoButton";

// Under a finished video, back after a newer one that was to take its place
// didn't finish: that, and why.
export function AnswerVideoUnfinished({ id, why }: { id: string; why: string }) {
  const said = `The new video didn’t finish · ${why}`;
  return (
    <div
      data-find-skip
      className="mt-1 flex w-[640px] max-w-full items-center gap-2 text-[12px] leading-4 text-[var(--accent-red-text)]"
    >
      <span role="status" title={said} className="line-clamp-2 min-w-0 flex-1">
        {said}
      </span>
      <DismissVideoButton id={id} />
    </div>
  );
}
