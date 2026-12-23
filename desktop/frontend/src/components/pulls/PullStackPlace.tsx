import { Layers } from "lucide-react";
import { stackLabel, type PullStack } from "../../pullStacks";

/** Where a pull request stands among the ones built on one another. */
export function PullStackPlace({ stack }: { stack: PullStack }) {
  return (
    <span
      title={stack.on ? `Built on #${stack.on}. Merge that one first.` : "Others are built on this one. Merge it first."}
      className="inline-flex min-w-0 items-center gap-1 text-[var(--text-secondary)]"
    >
      <Layers size={12} className="shrink-0" aria-hidden="true" />
      <span className="truncate">{stackLabel(stack)}</span>
    </span>
  );
}
