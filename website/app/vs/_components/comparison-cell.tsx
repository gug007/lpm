import { ComparisonMark } from "@/components/vs/comparison-mark";

export type CellValue = boolean | string;

export function ComparisonCell({ value }: { value: CellValue }) {
  if (typeof value === "string") {
    return (
      <span className="block text-center text-xs text-gray-600 dark:text-gray-400 leading-snug">
        {value}
      </span>
    );
  }
  return (
    <span className="flex justify-center">
      <ComparisonMark value={value} />
    </span>
  );
}
