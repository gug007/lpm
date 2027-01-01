import type { ReactNode } from "react";
import { DocsMobileNav } from "./docs-mobile-nav";
import { DocsNavList } from "./docs-nav-list";
import { DocsOutline } from "./docs-outline";
import { DocsOutlineProvider } from "./docs-outline-provider";
import { DocsSidebarNav } from "./docs-sidebar-nav";
import { DocsSearch } from "./search/docs-search";
import { DocsSearchButton } from "./search/docs-search-button";

// "On this page" sits in the margin right of the column, so the docs stay
// aligned with the nav above them. Until that margin fits it, it is in the
// sidebar, over the list of pages.
export function DocsShell({
  current,
  children,
}: {
  current: string;
  children: ReactNode;
}) {
  return (
    <DocsOutlineProvider>
      <div className="relative mx-auto max-w-5xl px-6 pt-24 pb-20 sm:pt-28 lg:flex lg:gap-12">
        <aside className="hidden lg:block lg:w-48 lg:shrink-0">
          <div className="sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col">
            <DocsSearchButton className="mb-5 min-h-9 shrink-0 rounded-lg px-2.5 text-[13px]" />
            <DocsOutline className="mb-5 max-h-[calc((100dvh-6rem)/2)] shrink-0 overflow-y-auto border-b border-gray-200 pb-4 min-[1440px]:hidden dark:border-gray-800" />
            <DocsSidebarNav key={current}>
              <DocsNavList current={current} className="space-y-6" />
            </DocsSidebarNav>
          </div>
        </aside>
        <div data-docs-content className="min-w-0 lg:max-w-3xl lg:flex-1">
          <DocsSearchButton className="mb-3 min-h-11 rounded-2xl px-5 text-sm lg:hidden" />
          <DocsMobileNav current={current} />
          {children}
        </div>
        <div className="absolute inset-y-0 left-full hidden w-44 pt-28 pb-20 pl-5 min-[1440px]:block">
          <DocsOutline className="sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pb-6" />
        </div>
        <DocsSearch />
      </div>
    </DocsOutlineProvider>
  );
}
