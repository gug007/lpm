import type { ReactNode } from "react";

// An answer's video under it, as wide as a video in a reply. On its way, ready
// and stopped are the same size, so what's being read doesn't move as one turns
// into the next.
export function AnswerVideoFrame({
  children,
  caption,
  actions,
}: {
  /** The picture, filling the frame. */
  children: ReactNode;
  caption: ReactNode;
  actions: ReactNode;
}) {
  return (
    <figure data-find-skip className="m-0 mt-2.5 flex w-[640px] max-w-full flex-col gap-2 leading-normal">
      <div className="relative aspect-video overflow-hidden rounded-[14px] bg-[#17151c]">{children}</div>
      <figcaption className="flex min-h-7 items-center gap-2 text-[12px] leading-4 text-[var(--text-muted)]">
        {caption}
        {actions}
      </figcaption>
    </figure>
  );
}
