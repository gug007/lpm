import { GitFork } from "lucide-react";

/** Set in front of a forked session's name: which fork of the conversation it
 *  is. The original has none. */
export function ForkNumber({ n, className = "" }: { n: number; className?: string }) {
  return (
    <span
      data-fork-number={n}
      aria-label={`Fork ${n}`}
      className={`inline-flex shrink-0 items-center gap-0.5 opacity-85 ${className}`}
    >
      <GitFork size={11} aria-hidden="true" />
      <span aria-hidden="true" className="text-[10px] tabular-nums">
        {n}
      </span>
    </span>
  );
}
