import { Check, X } from "lucide-react";
import type { Cell } from "./matrix-data";

const ICON = "h-4 w-4";

// Positioned, so the sr-only label resolves against the cell and stays inside
// a table that scrolls sideways.
export function MatrixCell({ value }: { value: Cell }) {
  if (typeof value === "string") {
    return (
      <span className="text-xs leading-snug text-gray-600 dark:text-gray-400">
        {value}
      </span>
    );
  }
  return (
    <span className="relative inline-flex">
      {value ? (
        <Check aria-hidden="true" className={`${ICON} text-gray-900 dark:text-white`} />
      ) : (
        <X aria-hidden="true" className={`${ICON} text-gray-500 dark:text-gray-400`} />
      )}
      <span className="sr-only">{value ? "Yes" : "No"}</span>
    </span>
  );
}
