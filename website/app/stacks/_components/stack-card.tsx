import Link from "next/link";
import { stackPath } from "@/lib/links";
import { StackLogo } from "./stack-logo";
import type { StackSummary } from "./stack-summary";

export function StackCard({ stack }: { stack: StackSummary }) {
  return (
    <Link
      href={stackPath(stack.slug)}
      className="flex h-full gap-3.5 rounded-2xl border border-gray-200 p-4 transition-all duration-200 hover:border-gray-300 hover:bg-gray-50/50 hover:shadow-md sm:p-5 dark:border-gray-800 dark:hover:border-gray-700 dark:hover:bg-white/[0.02] dark:hover:shadow-none"
    >
      <StackLogo name={stack.name} logo={stack.logo} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base leading-snug font-semibold text-gray-900 dark:text-gray-100">
          {stack.name}
        </span>
        <span className="mt-0.5 truncate font-mono text-[13px] text-gray-600 dark:text-gray-400">
          {stack.cmd}
        </span>
        <span className="mt-auto pt-2 text-[13px] leading-snug text-gray-500 dark:text-gray-400">
          {stack.services}
        </span>
      </span>
    </Link>
  );
}
