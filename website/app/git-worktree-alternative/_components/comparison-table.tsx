import ComparisonCell from "./comparison-cell";
import type { ComparisonCellValue, ComparisonColumn } from "./comparison-data";

const MOBILE_GRID = {
  2: { grid: "max-md:grid-cols-2", span: "max-md:col-span-2" },
  3: { grid: "max-md:grid-cols-3", span: "max-md:col-span-3" },
} as const;

export type ComparisonTableRow = {
  label: string;
  cells: readonly ComparisonCellValue[];
};

// Below md, display:block/grid drops native table semantics; the explicit roles restore them.
export default function ComparisonTable({
  columns,
  rows,
  caption,
  labelWidth,
  columnWidths,
  highlightIndex,
}: {
  columns: ComparisonColumn[];
  rows: ComparisonTableRow[];
  caption: string;
  labelWidth: string;
  columnWidths: string[];
  highlightIndex?: number;
}) {
  const mobile = MOBILE_GRID[columns.length as keyof typeof MOBILE_GRID];
  return (
    <div className="relative overflow-clip rounded-2xl border border-gray-200 dark:border-gray-800">
      <table
        role="table"
        className="w-full text-left text-sm max-md:block md:table-fixed"
      >
        <caption className="sr-only">{caption}</caption>
        <thead
          role="rowgroup"
          className="sticky top-14 z-10 bg-gray-50 shadow-[0_1px_0_0_var(--hairline)] max-md:block dark:bg-[#161616]"
        >
          <tr role="row" className={`max-md:grid ${mobile.grid}`}>
            <th
              scope="col"
              role="columnheader"
              className={`px-5 py-4 max-md:sr-only ${labelWidth}`}
            >
              <span className="sr-only">Property</span>
            </th>
            {columns.map((column, index) => {
              const highlight = index === highlightIndex;
              const Icon = column.icon;
              return (
                <th
                  key={column.name}
                  scope="col"
                  role="columnheader"
                  className={`px-3 py-3 align-bottom md:px-5 md:py-4 ${columnWidths[index]} ${
                    highlight ? "bg-emerald-50 dark:bg-emerald-400/[0.07]" : ""
                  }`}
                >
                  <span className="flex flex-col gap-1 md:flex-row md:items-center md:gap-2">
                    <Icon
                      aria-hidden
                      className={`h-4 w-4 shrink-0 ${column.iconTone}`}
                    />
                    <span
                      className={`text-xs font-semibold sm:text-[13px] ${
                        highlight
                          ? "text-emerald-800 dark:text-emerald-300"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      {column.name}
                    </span>
                  </span>
                  <span className="mt-1 hidden text-[11px] font-medium uppercase tracking-widest text-gray-500 dark:text-gray-400 md:block">
                    {column.kind}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-md:block">
          {rows.map((row, rowIndex) => (
            <tr
              key={row.label}
              role="row"
              className={`max-md:grid ${mobile.grid} ${
                rowIndex < rows.length - 1
                  ? "border-b border-gray-200 dark:border-gray-800"
                  : ""
              }`}
            >
              <th
                scope="row"
                role="rowheader"
                className={`px-5 py-4 align-top font-medium text-gray-900 dark:text-gray-100 ${mobile.span} max-md:bg-gray-50/70 max-md:px-3 max-md:py-2 max-md:text-[13px] max-md:font-semibold max-md:dark:bg-white/[0.025]`}
              >
                {row.label}
              </th>
              {row.cells.map((cell, index) => (
                <ComparisonCell
                  key={columns[index].name}
                  cell={cell}
                  highlight={index === highlightIndex}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
