import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { stackPath } from "@/lib/links";
import { servicesSummary, type Stack } from "@/lib/stacks";

export function StackCard({ stack }: { stack: Stack }) {
  return (
    <Link
      href={stackPath(stack.slug)}
      className="group flex min-h-11 flex-col rounded-2xl border border-gray-200 p-5 transition-all duration-200 hover:border-gray-300 hover:bg-gray-50/50 hover:shadow-md dark:border-gray-800 dark:hover:border-gray-700 dark:hover:bg-white/[0.02] dark:hover:shadow-none"
    >
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-gray-100">
        {stack.name}
        <ArrowRight
          className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-70"
          aria-hidden
        />
      </span>
      <span className="mt-1.5 truncate font-mono text-xs text-gray-500 dark:text-gray-400">
        {stack.services[0].cmd}
      </span>
      <span className="mt-auto pt-3 text-[11px] text-gray-500 dark:text-gray-400">
        {servicesSummary(stack)}
      </span>
    </Link>
  );
}
