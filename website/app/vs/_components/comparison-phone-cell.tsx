import { Check, X } from "lucide-react";
import type { CellValue } from "./comparison-cell";

export function ComparisonPhoneCell({ value }: { value: CellValue }) {
  if (typeof value === "string") {
    return (
      <span className="text-xs leading-snug text-gray-600 dark:text-gray-400">
        {value}
      </span>
    );
  }
  return value ? (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-900 dark:text-white">
      <Check aria-hidden="true" className="h-3.5 w-3.5" />
      Yes
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
      <X aria-hidden="true" className="h-3.5 w-3.5" />
      No
    </span>
  );
}
