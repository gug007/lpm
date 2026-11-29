import type { ReactNode } from "react";
import { REFERENCE_LIST } from "./reference-styles";

export type ReferenceRow = { key: string; term: ReactNode; about: ReactNode };

// A term beside its description from md up, and above it on a phone, so a
// long flag never pushes the page sideways.
export function ReferenceRows({ rows }: { rows: ReferenceRow[] }) {
  return (
    <dl className={REFERENCE_LIST}>
      {rows.map(({ key, term, about }) => (
        <div
          key={key}
          className="grid gap-1 px-4 py-2.5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-5"
        >
          <dt className="min-w-0 break-words font-mono text-[12px] font-semibold leading-relaxed text-gray-900 dark:text-gray-100">
            {term}
          </dt>
          <dd className="min-w-0 leading-relaxed text-gray-600 dark:text-gray-400">
            {about}
          </dd>
        </div>
      ))}
    </dl>
  );
}
