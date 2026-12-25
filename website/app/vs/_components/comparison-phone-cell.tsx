import { ComparisonMark } from "@/components/vs/comparison-mark";
import type { CellValue } from "./comparison-cell";

export function ComparisonPhoneCell({ value }: { value: CellValue }) {
  if (typeof value === "string") {
    return (
      <span className="text-xs leading-snug text-gray-600 dark:text-gray-400">
        {value}
      </span>
    );
  }
  return <ComparisonMark value={value} showLabel />;
}
