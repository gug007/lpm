import { ComparisonMark } from "./comparison-mark";

export type MatrixCell = boolean | "partial" | string;

export function MatrixCellValue({ value }: { value: MatrixCell }) {
  if (typeof value === "string" && value !== "partial") {
    return (
      <span className="block text-center text-xs leading-snug [overflow-wrap:anywhere] text-gray-600 dark:text-gray-400">
        {value}
      </span>
    );
  }
  return (
    <span className="flex justify-center">
      <ComparisonMark value={value as boolean | "partial"} />
    </span>
  );
}
