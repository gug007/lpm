import { SectionHeader } from "@/components/section-header";
import { MatrixCell } from "./matrix-cell";
import { COLUMNS, ROWS } from "./matrix-data";

const LPM_TINT = "bg-gray-100/70 dark:bg-white/[0.04]";

export default function Matrix() {
  return (
    <section id="matrix" className="scroll-mt-20 py-16 sm:py-20">
      <div className="mx-auto max-w-5xl px-6">
        <SectionHeader
          title="Foreman, Overmind, PM2 and lpm side by side"
          description="Including the rows where lpm is the one without."
          className="mb-10"
        />

        <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 md:block dark:border-gray-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/60 dark:border-gray-800 dark:bg-white/[0.02]">
                <th
                  scope="col"
                  className="w-[28%] px-5 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
                >
                  <span className="sr-only">Question</span>
                </th>
                {COLUMNS.map((column, i) => (
                  <th
                    key={column}
                    scope="col"
                    className={`w-[18%] px-4 py-4 text-left font-semibold ${
                      i === 0
                        ? `${LPM_TINT} text-gray-900 dark:text-white`
                        : "text-gray-500 dark:text-gray-400"
                    }`}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
              {ROWS.map(({ label, cells }) => (
                <tr key={label}>
                  <th
                    scope="row"
                    className="px-5 py-3.5 text-left font-normal text-gray-700 dark:text-gray-300"
                  >
                    {label}
                  </th>
                  {cells.map((cell, i) => (
                    <td
                      key={COLUMNS[i]}
                      className={`px-4 py-3.5 align-middle ${i === 0 ? LPM_TINT : ""}`}
                    >
                      <MatrixCell value={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="space-y-3 md:hidden">
          {ROWS.map(({ label, cells }) => (
            <li
              key={label}
              className="overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800"
            >
              <p className="border-b border-gray-200 bg-gray-50/60 px-4 py-3 text-sm font-medium leading-snug text-gray-900 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-100">
                {label}
              </p>
              <dl className="divide-y divide-gray-100 dark:divide-gray-800">
                {cells.map((cell, i) => (
                  <div
                    key={COLUMNS[i]}
                    className={`flex items-center justify-between gap-6 px-4 py-2.5 ${i === 0 ? LPM_TINT : ""}`}
                  >
                    <dt
                      className={`shrink-0 text-[12px] ${
                        i === 0
                          ? "font-semibold text-gray-900 dark:text-white"
                          : "text-gray-500 dark:text-gray-400"
                      }`}
                    >
                      {COLUMNS[i]}
                    </dt>
                    <dd className="min-w-0 text-right">
                      <MatrixCell value={cell} />
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
