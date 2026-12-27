import { GitFork } from "lucide-react";

/** Which fork of the conversation a session is. The original has none. */
export function ForkNumber({ n }: { n: number }) {
  return (
    <span data-fork-number={n} aria-label={`Fork ${n}`} className="inline-flex shrink-0 items-center gap-0.5 opacity-85">
      <GitFork size={11} aria-hidden="true" />
      <span aria-hidden="true" className="text-[10px] tabular-nums">
        {n}
      </span>
    </span>
  );
}
