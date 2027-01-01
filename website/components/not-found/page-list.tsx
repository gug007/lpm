import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { SitePage } from "./site-pages";

export function PageList({ about, pages }: { about: string; pages: SitePage[] }) {
  return (
    <div className="text-left">
      <h2 id="matching-pages" className="mb-2 text-[13px] text-gray-500 dark:text-gray-400">
        Pages about {about}
      </h2>
      <ul
        aria-labelledby="matching-pages"
        className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 dark:divide-gray-800 dark:border-gray-800"
      >
        {pages.map(({ href, title, place }) => (
          <li key={href}>
            <Link
              href={href}
              className="group flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-sm font-semibold text-gray-900 transition-colors hover:bg-gray-50 focus-visible:outline-2 focus-visible:-outline-offset-2 dark:text-white dark:hover:bg-white/[0.05]"
            >
              <span className="min-w-0">
                {title}
                {place && `, ${place}`}
              </span>
              <ArrowRight
                className="h-[15px] w-[15px] shrink-0 text-gray-500 transition-transform group-hover:translate-x-0.5 dark:text-gray-400"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
