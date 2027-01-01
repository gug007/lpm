import type { ReactNode } from "react";
import { REFERENCE_LIST } from "./reference-styles";

export type EventRow = { name: string; value: string; about: ReactNode };

// What can start an automation: its name in the app, and the value the command
// line and the config know it by.
export function EventRows({ rows }: { rows: EventRow[] }) {
  return (
    <dl className={REFERENCE_LIST}>
      {rows.map(({ name, value, about }) => (
        <div
          key={value}
          className="grid gap-1 px-4 py-3 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] md:gap-5"
        >
          <dt className="flex items-center justify-between gap-3 md:flex-col md:items-start md:justify-start md:gap-1.5">
            <span className="font-semibold text-gray-900 dark:text-gray-100">{name}</span>{" "}
            <code className="shrink-0 rounded border border-gray-200 px-1.5 py-px font-mono text-[11px] text-gray-600 dark:border-gray-700 dark:text-gray-300">
              {value}
            </code>
          </dt>
          <dd className="min-w-0 leading-relaxed text-gray-600 dark:text-gray-400">{about}</dd>
        </div>
      ))}
    </dl>
  );
}
