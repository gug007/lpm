import Link from "next/link";
import { SectionHeader } from "@/components/section-header";
import { STICKY_FROM_LG, TABLE_ROW } from "@/components/vs/table-styles";
import NewerTerminals from "./newer-terminals";
import { COLUMNS, TERMINALS } from "./terminals-data";
import { TerminalTableMobile } from "./terminal-table-mobile";

const HEADER = `border-b border-gray-200 bg-gray-50 py-4 text-left font-medium text-gray-500 dark:border-gray-800 dark:bg-[#171717] dark:text-gray-400 ${STICKY_FROM_LG}`;

export default function TerminalTable() {
  return (
    <section id="compare" className="scroll-mt-20 py-14 sm:py-16">
      <div className="mx-auto max-w-6xl px-6">
        <SectionHeader
          eyebrow="All eight at a glance"
          title="Which Mac terminal is best for what"
          description="Every one of these is free to use. They differ in what they do beyond showing you a prompt."
          className="mb-10"
        />

        <div className="hidden overflow-x-auto rounded-2xl border border-gray-200 md:block lg:overflow-clip dark:border-gray-800">
          <table className="w-full min-w-[60rem] border-separate border-spacing-0 text-sm">
            <caption className="sr-only">
              Eight terminals for Mac compared
            </caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className={`sticky left-0 z-20 px-5 lg:z-30 ${HEADER}`}
                >
                  Terminal
                </th>
                {COLUMNS.map(({ key, label }) => (
                  <th
                    key={key}
                    scope="col"
                    className={`px-4 ${HEADER}`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TERMINALS.map((terminal) => (
                <tr key={terminal.name} className={TABLE_ROW}>
                  <th
                    scope="row"
                    className="sticky left-0 z-10 bg-white px-5 py-4 text-left align-top font-semibold whitespace-nowrap text-gray-900 dark:bg-[#111] dark:text-white"
                  >
                    {terminal.compareHref ? (
                      <Link
                        href={terminal.compareHref}
                        className="underline decoration-gray-300 underline-offset-4 hover:decoration-current dark:decoration-gray-600"
                      >
                        {terminal.name}
                      </Link>
                    ) : (
                      terminal.name
                    )}
                  </th>
                  {COLUMNS.map(({ key }) => (
                    <td
                      key={key}
                      className="px-4 py-4 align-top leading-relaxed text-gray-600 dark:text-gray-400"
                    >
                      {terminal[key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TerminalTableMobile />
        <NewerTerminals />
      </div>
    </section>
  );
}
