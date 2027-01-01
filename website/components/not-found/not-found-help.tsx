"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowRight } from "lucide-react";
import { DocsSearchButton } from "@/components/docs/search/docs-search-button";
import type { Suggestions } from "./closest-page";
import { PageList } from "./page-list";

const DocsSearch = dynamic(
  () => import("@/components/docs/search/docs-search").then((m) => m.DocsSearch),
  { ssr: false },
);

const noChanges = () => () => {};

// The 404 page is one static file, so only the browser knows which address was
// asked for. Next.js sends that file's contents along with every page, which is
// why the list of pages and the search box load here, once they are needed.
export function NotFoundHelp() {
  const path = useSyncExternalStore(
    noChanges,
    () => window.location.pathname,
    () => null,
  );
  const [{ page: suggestion, matches }, setSuggestions] = useState<Suggestions>({});

  useEffect(() => {
    if (!path) return;
    let left = false;
    import("./closest-page").then(
      ({ suggestPages }) => {
        if (!left) setSuggestions(suggestPages(path));
      },
      () => {},
    );
    return () => {
      left = true;
    };
  }, [path]);

  return (
    <>
      <p className="mx-auto mt-5 flex max-w-lg flex-wrap items-baseline justify-center gap-x-1.5 text-base leading-relaxed text-gray-600 dark:text-gray-400">
        {path ? (
          <>
            There is nothing at
            <code className="max-w-full truncate rounded-md bg-gray-100 px-1.5 font-mono text-[0.9em] text-gray-900 dark:bg-white/[0.08] dark:text-gray-100">
              {path}
            </code>
          </>
        ) : (
          "The link may be old, or the page may have moved."
        )}
      </p>
      <div className="mx-auto mt-8 grid max-w-md gap-2.5">
        {suggestion && (
          <Link
            href={suggestion.href}
            className="group flex min-h-16 items-center justify-between gap-4 rounded-xl border-[1.5px] border-gray-900 px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:border-white dark:hover:bg-white/[0.05]"
          >
            <span className="min-w-0">
              <span className="block text-[13px] text-gray-500 dark:text-gray-400">
                Did you mean
              </span>
              <span className="block font-semibold text-gray-900 dark:text-white">
                {suggestion.title}
                {suggestion.place && `, ${suggestion.place}`}
              </span>
            </span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-gray-900 transition-transform group-hover:translate-x-0.5 dark:text-white"
              aria-hidden
            />
          </Link>
        )}
        {matches && <PageList {...matches} />}
        <DocsSearchButton
          label="Search docs, guides and lessons"
          className="h-12 rounded-xl px-4 text-sm"
        />
      </div>
      <div className="text-left">
        <DocsSearch />
      </div>
    </>
  );
}
