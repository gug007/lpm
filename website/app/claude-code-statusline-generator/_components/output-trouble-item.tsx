import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function OutputTroubleItem({ question, children }: { question: string; children: ReactNode }) {
  return (
    <details className="group border-b border-gray-200 last:border-b-0 dark:border-gray-800">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3 transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900 dark:hover:bg-white/[0.03] dark:focus-visible:ring-white [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 text-[15px] font-medium text-gray-900 dark:text-gray-100">
          {question}
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </summary>
      <div className="space-y-3 px-5 pb-5 text-sm leading-relaxed text-gray-600 dark:text-gray-400">
        {children}
      </div>
    </details>
  );
}
