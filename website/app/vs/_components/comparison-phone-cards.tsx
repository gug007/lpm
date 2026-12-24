import { LPM_HEADING, LPM_TINT } from "@/components/vs/table-styles";
import { ComparisonColumnLabel } from "./comparison-column-label";
import { ComparisonPhoneCell } from "./comparison-phone-cell";
import type { ComparisonTableProps } from "./comparison-table";

export function ComparisonPhoneCards<Key extends string>({
  columns,
  rows,
}: ComparisonTableProps<Key>) {
  return (
    <ul className="space-y-3 md:hidden">
      {rows.map((row) => (
        <li
          key={row.label}
          className="overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800"
        >
          <div className="border-b border-gray-200 bg-gray-50/60 px-4 py-3 text-sm leading-snug text-gray-700 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-300">
            {row.label}
          </div>
          <dl className="divide-y divide-gray-100 dark:divide-gray-800">
            {columns.map((column) => (
              <div
                key={column.key}
                className={`flex items-center justify-between gap-4 px-4 py-2.5 ${
                  column.key === "lpm" ? LPM_TINT : ""
                }`}
              >
                <dt
                  className={`shrink-0 text-[12px] ${
                    column.key === "lpm"
                      ? `font-semibold ${LPM_HEADING}`
                      : "text-gray-500 dark:text-gray-400"
                  }`}
                >
                  <ComparisonColumnLabel column={column} />
                </dt>
                <dd className="min-w-0 text-right">
                  <ComparisonPhoneCell value={row[column.key]} />
                </dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}
