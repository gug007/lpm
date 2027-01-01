import { Fragment } from "react";
import { ArrowDown } from "lucide-react";

export type PageJump = { href: `#${string}`; label: string };

// The row under a long page's hero that leads to its parts.
export function PageJumps({ jumps }: { jumps: PageJump[] }) {
  return (
    <nav
      aria-label="On this page"
      className="mt-[clamp(0.75rem,2vh,1.25rem)] flex flex-col items-center sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-5 sm:gap-y-2"
    >
      {jumps.map(({ href, label }, index) => (
        <Fragment key={href}>
          {index > 0 && (
            <span aria-hidden className="hidden text-gray-300 sm:inline dark:text-gray-700">
              ·
            </span>
          )}
          <a
            href={href}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-gray-500 transition-colors hover:text-gray-900 sm:min-h-0 dark:text-gray-400 dark:hover:text-white"
          >
            {label}
            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
          </a>
        </Fragment>
      ))}
    </nav>
  );
}
