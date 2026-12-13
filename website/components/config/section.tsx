import type { ReactNode } from "react";
import { DocsTitle } from "@/components/docs/docs-title";

// Each section is a docs page of its own, so its title is the page's h1.
export function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article>
      <DocsTitle>{title}</DocsTitle>
      {description && (
        <div className="mt-4 text-pretty text-[15px] leading-relaxed text-gray-600 dark:text-gray-400">
          {description}
        </div>
      )}
      <div className="mt-8">{children}</div>
    </article>
  );
}
