import type { ReactNode } from "react";
import { SectionHeader } from "@/components/section-header";
import { MatrixCellValue, type MatrixCell } from "./matrix-cell";
import { LPM_HEADING, LPM_TINT, TABLE_ROW } from "./table-styles";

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
  "sticky top-14 z-10 border-b border-gray-200 px-1.5 py-3.5 after:pointer-events-none after:absolute after:inset-x-0 after:top-[calc(100%+1px)] after:h-2 after:bg-linear-to-b after:from-black/[0.07] after:to-transparent dark:after:from-black/40 md:px-3 md:py-4 dark:border-gray-800";
const CELL = "px-1.5 py-3 align-middle md:px-3 md:py-4";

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
          <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th
                  scope="col"
                  className={`${HEADER} w-[35%] bg-background text-left text-[13px] font-medium text-gray-500 md:w-1/2 md:px-5 md:text-sm dark:text-gray-400`}
                >
                  Capability
                </th>
                <th
                  scope="col"
                  className={`${HEADER} ${LPM_TINT} ${LPM_HEADING} text-center font-semibold`}
                >
                  lpm
                </th>
                <th
                  scope="col"
                  className={`${HEADER} bg-background text-center font-semibold text-gray-700 dark:text-gray-200`}
                >
                  {competitorName}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label} className={TABLE_ROW}>
                  <th
                    scope="row"
                    className={`${CELL} text-left text-[13px] leading-snug font-normal text-gray-700 md:px-5 md:text-sm dark:text-gray-300`}
                  >
                    {row.label}
                  </th>
                  <td className={`${CELL} ${LPM_TINT}`}>
                    <MatrixCellValue value={row.lpm} />
                  </td>
                  <td className={CELL}>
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
