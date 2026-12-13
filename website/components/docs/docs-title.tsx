import type { ReactNode } from "react";
import { DocsPageActions } from "./page-actions/docs-page-actions";

export function DocsTitle({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <h1 className="min-w-0 text-balance text-3xl font-bold tracking-tight text-gray-900 dark:text-white">
        {children}
      </h1>
      <DocsPageActions />
    </div>
  );
}
