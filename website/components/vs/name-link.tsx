import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

const UNDERLINE =
  "underline decoration-gray-300 decoration-1 underline-offset-4 transition-colors hover:decoration-current dark:decoration-gray-600";

// A tool's name that leads to its own page: with an arrow when that is on
// another site, and plain when it has none.
export function NameLink({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return children;
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={UNDERLINE}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="group/name">
      <span className={`${UNDERLINE} group-hover/name:decoration-current`}>{children}</span>
      <ArrowUpRight
        className="ml-1 inline-block h-[15px] w-[15px] align-[-1px] text-gray-400 dark:text-gray-500"
        aria-hidden
      />
    </a>
  );
}
