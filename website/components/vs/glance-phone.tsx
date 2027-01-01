"use client";

import { useId, useState } from "react";
import { CHIP_LARGE, CHIP_OFF, CHIP_ON } from "@/components/chip-styles";
import { glanceTone, type GlanceTableProps } from "./glance";

// On a phone the table compares one fact at a time: pick it, and every app
// shows its answer.
export function GlancePhone<Key extends string>({
  columns,
  rows,
  referenceName,
}: GlanceTableProps<Key>) {
  const listId = useId();
  const [picked, setPicked] = useState(columns[0].key);
  return (
    <div className="md:hidden">
      <div role="group" aria-label="Compare" className="mb-3.5 flex flex-wrap gap-2">
        {columns.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={picked === key}
            aria-controls={listId}
            onClick={() => setPicked(key)}
            className={`${CHIP_LARGE} ${picked === key ? CHIP_ON : CHIP_OFF}`}
          >
            {label}
          </button>
        ))}
      </div>
      <dl
        id={listId}
        className="divide-y divide-gray-200 overflow-hidden rounded-2xl border border-gray-200 text-sm dark:divide-gray-800 dark:border-gray-800"
      >
        {rows.map((row) => (
          <div
            key={row.name}
            className={`flex justify-between gap-4 px-4 py-[11px] ${glanceTone(row.name, referenceName)}`}
          >
            <dt className="w-28 shrink-0 font-semibold text-gray-900 dark:text-white">
              {row.name}
              {row.name === referenceName && (
                <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                  for reference
                </span>
              )}
            </dt>
            <dd className="min-w-0 text-right text-gray-700 dark:text-gray-300">{row[picked]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
