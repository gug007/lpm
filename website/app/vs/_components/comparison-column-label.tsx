import Link from "next/link";
import type { ComparisonColumn } from "./comparison-table";

export function ComparisonColumnLabel({
  column,
}: {
  column: ComparisonColumn<string>;
}) {
  if (!column.href) return column.label;
  return (
    <Link
      href={column.href}
      className="underline decoration-gray-300 underline-offset-4 transition-colors hover:text-gray-900 hover:decoration-current dark:decoration-gray-600 dark:hover:text-white"
    >
      {column.label}
    </Link>
  );
}
