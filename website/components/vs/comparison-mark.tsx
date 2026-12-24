import { Check, Minus, X } from "lucide-react";

export type MarkValue = boolean | "partial";

const MARKS = {
  yes: {
    icon: Check,
    label: "Yes",
    tile: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300",
    stroke: 2.5,
  },
  partial: {
    icon: Minus,
    label: "Partial",
    tile: "text-gray-500 dark:text-gray-400",
    stroke: 2,
  },
  no: {
    icon: X,
    label: "No",
    tile: "text-gray-400 dark:text-gray-600",
    stroke: 2,
  },
};

// The wrapper is positioned so the absolutely positioned `sr-only` label
// resolves against the cell rather than the page: inside a table wide enough to
// scroll, a label whose containing block is the page escapes the scroller and
// stretches the document instead.
export function ComparisonMark({
  value,
  showLabel = false,
}: {
  value: MarkValue;
  showLabel?: boolean;
}) {
  const {
    icon: Icon,
    label,
    tile,
    stroke,
  } = MARKS[value === "partial" ? "partial" : value ? "yes" : "no"];
  return (
    <span className="relative inline-flex items-center gap-1.5 align-middle">
      <span
        aria-hidden="true"
        className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full ${tile}`}
      >
        <Icon className="h-3.5 w-3.5" strokeWidth={stroke} />
      </span>
      <span
        className={
          showLabel
            ? "text-xs text-gray-600 dark:text-gray-400"
            : "sr-only"
        }
      >
        {label}
      </span>
    </span>
  );
}
