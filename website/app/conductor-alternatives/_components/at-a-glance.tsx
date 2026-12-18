import { SectionHeader } from "@/components/section-header";
import { checkedLabel } from "@/lib/rival-facts";
import {
  ALTERNATIVES,
  ALTERNATIVES_CHECKED,
  CONDUCTOR_ROW,
  type GlanceRow,
} from "./alternatives-data";

const COLUMNS: { key: Exclude<keyof GlanceRow, "name" | "href">; label: string }[] = [
  { key: "runsOn", label: "Runs on" },
  { key: "price", label: "Price for one person" },
  { key: "source", label: "Source code" },
  { key: "phone", label: "Phone app" },
  { key: "devServers", label: "Starts your dev servers" },
];

const ROWS = [CONDUCTOR_ROW, ...ALTERNATIVES];

const rowTone = (row: GlanceRow) =>
  row === CONDUCTOR_ROW
    ? "bg-gray-50/80 dark:bg-white/[0.025]"
    : row.name === "lpm"
      ? "bg-gray-100/70 dark:bg-white/[0.04]"
      : "";

export default function AtAGlance() {
  return (
    <section id="at-a-glance" className="scroll-mt-20 py-16 sm:py-20">
      <div className="max-w-6xl mx-auto px-6">
        <SectionHeader
          eyebrow="At a glance"
          title="Conductor and the ten alternatives, side by side"
          description={`Read on each tool's own site or repository on ${checkedLabel(ALTERNATIVES_CHECKED)} or later. Where a site says nothing, the cell says so instead of "no".`}
          className="mb-10"
        />

        <div className="hidden md:block overflow-x-auto rounded-2xl border border-gray-200 dark:border-gray-800">
          <table className="w-full min-w-[56rem] text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-800">
                <th
                  scope="col"
                  className="px-5 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
                >
                  App
                </th>
                {COLUMNS.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className="px-4 py-4 text-left font-medium text-gray-500 dark:text-gray-400"
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-800">
              {ROWS.map((row) => (
                <tr key={row.name} className={rowTone(row)}>
                  <th
                    scope="row"
                    className="px-5 py-3.5 text-left align-top font-semibold text-gray-900 dark:text-white"
                  >
                    {row.name}
                    {row === CONDUCTOR_ROW && (
                      <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                        for reference
                      </span>
                    )}
                  </th>
                  {COLUMNS.map((column) => (
                    <td
                      key={column.key}
                      className="px-4 py-3.5 align-top leading-snug text-gray-600 dark:text-gray-400"
                    >
                      {row[column.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <ul className="space-y-3 md:hidden">
          {ROWS.map((row) => (
            <li
              key={row.name}
              className={`rounded-2xl border border-gray-200 p-4 dark:border-gray-800 ${rowTone(row)}`}
            >
              <h3 className="text-sm font-semibold text-gray-900 dark:text-white">
                {row.name}
                {row === CONDUCTOR_ROW && (
                  <span className="font-normal text-gray-500 dark:text-gray-400">
                    {" "}
                    · for reference
                  </span>
                )}
              </h3>
              <dl className="mt-2 space-y-1.5 text-sm">
                {COLUMNS.map((column) => (
                  <div key={column.key} className="flex justify-between gap-4">
                    <dt className="shrink-0 text-xs text-gray-500 dark:text-gray-400">
                      {column.label}
                    </dt>
                    <dd className="text-right text-gray-700 dark:text-gray-300">
                      {row[column.key]}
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
