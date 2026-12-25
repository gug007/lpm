import { LPM_HEADING, LPM_TINT, TABLE_ROW } from "@/components/vs/table-styles";
import { ComparisonCell, type CellValue } from "./comparison-cell";
import { ComparisonColumnLabel } from "./comparison-column-label";
import { ComparisonPhoneCards } from "./comparison-phone-cards";

export type ComparisonColumn<Key extends string> = {
  key: Key;
  label: string;
  // The tool's own comparison page, where it has one.
  href?: string;
};

export type ComparisonRow<Key extends string> = {
  label: string;
} & Record<Key, CellValue>;

export type ComparisonTableProps<Key extends string> = {
  columns: ComparisonColumn<Key>[];
  rows: ComparisonRow<Key>[];
};

// The header stays under the nav from `lg` up, where the whole table fits. Below
// that it scrolls sideways, and a sticky cell would stick to that scroller.
const HEADER =
  "border-b border-gray-200 lg:sticky lg:top-14 lg:z-20 lg:after:pointer-events-none lg:after:absolute lg:after:inset-x-0 lg:after:top-[calc(100%+1px)] lg:after:h-2 lg:after:bg-linear-to-b lg:after:from-black/[0.07] lg:after:to-transparent lg:dark:after:from-black/40 dark:border-gray-800";
const FIRST_COLUMN =
  "sticky left-0 bg-background max-lg:shadow-[1px_0_0_0_var(--hairline)]";

export function ComparisonTable<Key extends string>({
  columns,
  rows,
}: ComparisonTableProps<Key>) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-gray-200 md:block lg:overflow-clip dark:border-gray-800">
        <div className="overflow-x-auto lg:overflow-visible">
          <table className="w-full min-w-[60rem] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  className={`${HEADER} ${FIRST_COLUMN} z-30 min-w-[12rem] px-5 py-4 text-left font-medium text-gray-500 sm:min-w-[14rem] lg:z-30 dark:text-gray-400`}
                >
                  Capability
                </th>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={`${HEADER} px-3 py-4 text-center text-xs font-semibold ${
                      column.key === "lpm"
                        ? `${LPM_HEADING} ${LPM_TINT}`
                        : "bg-background text-gray-600 dark:text-gray-300"
                    }`}
                  >
                    <ComparisonColumnLabel column={column} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className={TABLE_ROW}>
                  <th
                    scope="row"
                    className={`${FIRST_COLUMN} z-10 px-5 py-4 text-left align-middle leading-snug font-normal text-gray-700 dark:text-gray-300`}
                  >
                    {row.label}
                  </th>
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={`px-3 py-4 align-middle ${
                        column.key === "lpm" ? LPM_TINT : ""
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
      <ComparisonPhoneCards columns={columns} rows={rows} />
    </>
  );
}
