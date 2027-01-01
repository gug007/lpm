import { stackPath } from "@/lib/links";
import type { StackSummary } from "./stack-summary";
import { StackTile } from "./stack-tile";

export function StackCard({ stack }: { stack: StackSummary }) {
  return (
    <StackTile href={stackPath(stack.slug)} name={stack.name} logo={stack.logo}>
      <span className="mt-0.5 truncate font-mono text-[13px] text-gray-600 dark:text-gray-400">
        {stack.cmd}
      </span>
      <span className="mt-auto pt-2 text-[13px] leading-snug text-gray-500 dark:text-gray-400">
        {stack.services}
      </span>
    </StackTile>
  );
}
