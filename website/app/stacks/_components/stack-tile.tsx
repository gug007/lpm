import type { ReactNode } from "react";
import Link from "next/link";
import { StackLogo } from "./stack-logo";
import type { StackSummary } from "./stack-summary";

export function StackTile({
  href,
  name,
  logo,
  children,
}: Pick<StackSummary, "name" | "logo"> & { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="flex h-full gap-3.5 rounded-2xl border border-gray-200 p-4 transition-all duration-200 hover:border-gray-300 hover:bg-gray-50/50 hover:shadow-md sm:p-5 dark:border-gray-800 dark:hover:border-gray-700 dark:hover:bg-white/[0.02] dark:hover:shadow-none"
    >
      <StackLogo name={name} logo={logo} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-base leading-snug font-semibold text-gray-900 dark:text-gray-100">
          {name}
        </span>
        {children}
      </span>
    </Link>
  );
}
