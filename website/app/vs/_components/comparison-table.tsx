import { ComparisonCell, type CellValue } from "./comparison-cell";
import { ComparisonColumnLabel } from "./comparison-column-label";
import { ComparisonPhoneCell } from "./comparison-phone-cell";

export type ComparisonColumn<Key extends string> = {
  key: Key;
  label: string;
  // The tool's own comparison page, where it has one.
  href?: string;
};

export type ComparisonRow<Key extends string> = {
  label: string;
} & Record<Key, CellValue>;

type Props<Key extends string> = {
  columns: ComparisonColumn<Key>[];
  rows: ComparisonRow<Key>[];
};

const HIGHLIGHT = "bg-gray-100/70 dark:bg-white/[0.04]";
const STICKY =
  "sticky left-0 z-10 bg-background shadow-[1px_0_0_0_var(--hairline)]";

export function ComparisonTable<Key extends string>({
  columns,
  rows,
}: Props<Key>) {
  return (
    <>
      <div className="hidden md:block rounded-2xl border border-gray-200 dark:border-gray-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[60rem] text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-800">
                <th
                  scope="col"
                  className={`${STICKY} min-w-[12rem] sm:min-w-[14rem] text-left font-medium text-gray-500 dark:text-gray-400 px-5 py-4`}
                >
                  Capability
                </th>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={`px-3 py-4 text-center text-xs font-semibold ${
                      column.key === "lpm"
                        ? `text-gray-900 dark:text-white ${HIGHLIGHT}`
                        : "text-gray-500 dark:text-gray-400"
                    }`}
                  >
                    <ComparisonColumnLabel column={column} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr
                  key={row.label}
                  className={
                    index !== rows.length - 1
                      ? "border-b border-gray-200 dark:border-gray-800"
                      : ""
                  }
                >
                  <th
                    scope="row"
                    className={`${STICKY} text-left font-normal text-gray-700 dark:text-gray-300 px-5 py-4 align-middle leading-snug`}
                  >
                    {row.label}
                  </th>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`px-3 py-4 align-middle ${
                        column.key === "lpm" ? HIGHLIGHT : ""
                      }`}
                    >
                      <ComparisonCell value={row[column.key]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
                    column.key === "lpm" ? HIGHLIGHT : ""
                  }`}
                >
                  <dt
                    className={`shrink-0 text-[12px] ${
                      column.key === "lpm"
                        ? "font-semibold text-gray-900 dark:text-white"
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
    </>
  );
}
