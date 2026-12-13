import type { ReactNode } from "react";

export function LayoutStep({
  number,
  id,
  title,
  hint,
  children,
}: {
  number: number;
  id: string;
  title: string;
  hint: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="mb-5 flex items-start gap-3">
        <span
          aria-hidden
          className="mt-px inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gray-900 font-mono text-[13px] font-semibold tabular-nums text-white dark:bg-white dark:text-gray-900"
        >
          {number}
        </span>
        <div className="min-w-0">
          <h3
            id={id}
            tabIndex={-1}
            className="text-lg font-semibold leading-7 tracking-tight text-gray-900 outline-none dark:text-white"
          >
            <span className="sr-only">Step {number}: </span>
            {title}
          </h3>
          <p className="mt-0.5 text-pretty text-sm leading-relaxed text-gray-500 dark:text-gray-400">
            {hint}
          </p>
        </div>
      </div>
      {children}
    </section>
  );
}
