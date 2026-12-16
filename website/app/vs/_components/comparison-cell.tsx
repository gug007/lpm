import { Check, X } from "lucide-react";

export type CellValue = boolean | string;

// The wrapper is positioned so the absolutely positioned `sr-only` label
// resolves against the cell rather than the page: these tables are wider than
// the viewport, and a label whose containing block is the page escapes the
// scroller and stretches the document with it.
export function ComparisonCell({ value }: { value: CellValue }) {
  if (typeof value === "string") {
    return (
      <span className="block text-center text-xs text-gray-600 dark:text-gray-400 leading-snug">
        {value}
      </span>
    );
  }
  const Icon = value ? Check : X;
  return (
    <span className="relative block">
      <Icon
        aria-hidden="true"
        className={`mx-auto w-4 h-4 ${
          value
            ? "text-gray-900 dark:text-white"
            : "text-gray-500 dark:text-gray-400"
        }`}
      />
      <span className="sr-only">{value ? "Yes" : "No"}</span>
    </span>
  );
}
