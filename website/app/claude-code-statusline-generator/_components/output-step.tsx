import type { ReactNode } from "react";
import { Check } from "lucide-react";

export function OutputStep({
  marker,
  title,
  description,
  done = false,
  last = false,
  className = "",
  railClassName = "",
  children,
}: {
  marker: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  done?: boolean;
  last?: boolean;
  className?: string;
  railClassName?: string;
  children?: ReactNode;
}) {
  return (
    <li className={`relative grid min-w-0 grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3 sm:gap-x-3.5 ${className}`}>
      {!last && (
        <span
          aria-hidden
          className={`absolute bottom-1 left-3 top-8 w-px -translate-x-1/2 bg-gray-200 dark:bg-gray-800 ${railClassName}`}
        />
      )}
      <span
        aria-hidden
        className={`relative mt-1 flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[11px] font-semibold tabular-nums transition-colors duration-200 motion-reduce:transition-none ${
          done
            ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-gray-950"
            : "border-gray-300 bg-white text-gray-600 dark:border-gray-700 dark:bg-[#111] dark:text-gray-300"
        }`}
      >
        {done ? <Check className="h-3 w-3" strokeWidth={3} /> : marker}
      </span>
      <div className={`min-w-0 ${last ? "" : "pb-7"}`}>
        <h4 className="flex min-h-8 flex-wrap items-center gap-x-2 text-sm font-semibold text-gray-900 dark:text-gray-100">
          {typeof marker === "string" && <span className="sr-only">Step {marker}:</span>}
          {title}
          {done && <span className="sr-only">(done)</span>}
        </h4>
        {description && (
          <div className="mb-3 text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
            {description}
          </div>
        )}
        {children}
      </div>
    </li>
  );
}
