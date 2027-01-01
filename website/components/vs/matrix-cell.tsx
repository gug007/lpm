import { ComparisonMark } from "./comparison-mark";

export type MatrixCell = boolean | "partial" | string;

export function MatrixCellValue({ value }: { value: MatrixCell }) {
  if (typeof value === "string" && value !== "partial") {
    return (
      <span className="block text-[13px] leading-snug wrap-break-word md:text-center md:text-xs text-gray-600 dark:text-gray-400">
        {value}
      </span>
    );
  }
  return (
    <span className="flex md:justify-center">
      <ComparisonMark value={value as boolean | "partial"} />
    </span>
  );
}
