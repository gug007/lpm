import { ChevronDown } from "lucide-react";
import { COLUMNS, TERMINALS } from "./terminals-data";

const FACTS = COLUMNS.filter(({ key }) => key !== "bestFor");

export function TerminalTableMobile() {
  return (
    <ul className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 md:hidden dark:divide-gray-800 dark:border-gray-800">
      {TERMINALS.map((terminal) => (
        <li key={terminal.name}>
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-[18px] py-[11px] focus-visible:-outline-offset-2 group-open:bg-gray-50/80 dark:group-open:bg-white/[0.03] [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold text-gray-900 dark:text-white">
                  {terminal.name}
                </span>
                <span className="block text-sm leading-snug text-gray-600 dark:text-gray-400">
                  <span className="sr-only">, best for: </span>
                  {terminal.bestFor}
                </span>
              </span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-gray-500 transition-transform duration-200 group-open:rotate-180 dark:text-gray-400"
                aria-hidden
              />
            </summary>
            <dl className="space-y-2 border-t border-gray-100 px-[18px] py-3.5 text-sm leading-relaxed dark:border-gray-800/60">
              {FACTS.map(({ key, label }) => (
                <div key={key} className="grid grid-cols-[7.5rem_1fr] gap-3">
                  <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
                  <dd className="text-gray-700 dark:text-gray-300">{terminal[key]}</dd>
                </div>
              ))}
            </dl>
          </details>
        </li>
      ))}
    </ul>
  );
}
