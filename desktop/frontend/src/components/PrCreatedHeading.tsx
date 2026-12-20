import type { ReactNode } from "react";
import { GitMerge } from "lucide-react";

/** The mark, title and line under it of the created screen, or of the merged
 *  one it turns into. */
export function PrCreatedHeading({
  merged,
  title,
  detail,
}: {
  merged: boolean;
  title: ReactNode;
  detail: ReactNode;
}) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 text-center">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-full ${
          merged ? "bg-[var(--accent-purple)]/10" : "bg-[var(--accent-green)]/10"
        }`}
      >
        {merged ? (
          <GitMerge size={20} className="text-[var(--accent-purple)]" />
        ) : (
          <svg
            width={20}
            height={20}
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--accent-green)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pr-check-animate"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        )}
      </div>
      <div className="flex flex-col items-center gap-1">
        <span className="flex items-center gap-2 text-base font-medium text-[var(--text-primary)]">{title}</span>
        <span className="text-xs text-[var(--text-muted)]">{detail}</span>
      </div>
    </div>
  );
}
