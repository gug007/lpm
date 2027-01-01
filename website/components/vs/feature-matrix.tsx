import type { ReactNode } from "react";
import { SectionHeader } from "@/components/section-header";
import { MatrixCellValue, type MatrixCell } from "./matrix-cell";
import { LPM_HEADING, LPM_TINT } from "./table-styles";

export type { MatrixCell };

export type MatrixRow = {
  label: string;
  lpm: MatrixCell;
  competitor: MatrixCell;
};

type Props = {
  id?: string;
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  competitorName: string;
  rows: MatrixRow[];
  footnote?: ReactNode;
};

// Stays under the nav while the rows scroll.
const HEADER =
  "border-b border-gray-200 px-3 py-3 max-md:text-left md:sticky md:top-14 md:z-10 md:py-4 header-shadow dark:border-gray-800";
const CELL =
  "px-3 align-middle max-md:rounded-lg max-md:pt-1.5 max-md:pb-[7px] md:py-4 md:border-gray-200 md:group-not-last:border-b md:dark:border-gray-800";

// On a phone each row becomes a grid: its name across the table, the two
// answers side by side under it. The roles keep it a table for screen readers,
// which otherwise drop one whose rows aren't laid out as rows.
export function FeatureMatrix({
  id,
  eyebrow = "How it compares",
  title,
  description,
  competitorName,
  rows,
  footnote,
}: Props) {
  return (
    <section
      {...(id ? { id } : {})}
      className={`py-20 sm:py-24${id ? " scroll-mt-20" : ""}`}
    >
      <div className="max-w-3xl mx-auto px-6">
        <SectionHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
        />

        <div className="-mx-2 border-gray-200 md:mx-0 md:overflow-clip md:rounded-2xl md:border dark:border-gray-800">
          <table
            role="table"
            className="w-full table-fixed border-separate border-spacing-0 text-sm max-md:block"
          >
            <thead role="rowgroup" className="max-md:sticky max-md:top-14 max-md:z-10 max-md:block">
              <tr role="row" className="max-md:grid max-md:grid-cols-2">
                <th
                  role="columnheader"
                  scope="col"
                  className={`bg-background text-left font-medium text-gray-500 max-md:sr-only md:w-1/2 md:px-5 dark:text-gray-400 ${HEADER}`}
                >
                  Capability
                </th>
                <th
                  role="columnheader"
                  scope="col"
                  className={`${HEADER} max-md:relative ${LPM_TINT} ${LPM_HEADING} text-center font-semibold`}
                >
                  lpm
                </th>
                <th
                  role="columnheader"
                  scope="col"
                  className={`${HEADER} max-md:relative bg-background text-center font-semibold text-gray-700 dark:text-gray-200`}
                >
                  {competitorName}
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="max-md:block">
              {rows.map((row) => (
                <tr
                  key={row.label}
                  role="row"
                  className="group border-gray-200 max-md:grid max-md:grid-cols-2 max-md:pt-[9px] max-md:pb-[7px] max-md:not-last:border-b dark:border-gray-800"
                >
                  <th
                    role="rowheader"
                    scope="row"
                    className={`${CELL} text-left leading-snug text-gray-900 max-md:col-span-2 max-md:font-medium md:px-5 md:font-normal md:text-gray-700 dark:text-gray-100 md:dark:text-gray-300`}
                  >
                    {row.label}
                  </th>
                  <td role="cell" className={`${CELL} ${LPM_TINT}`}>
                    <MatrixCellValue value={row.lpm} />
                  </td>
                  <td role="cell" className={CELL}>
                    <MatrixCellValue value={row.competitor} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {footnote && (
          <p className="mt-6 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
            {footnote}
          </p>
        )}
      </div>
    </section>
  );
}
