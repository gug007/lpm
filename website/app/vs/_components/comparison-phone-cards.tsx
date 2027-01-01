"use client";

import { useId, useState } from "react";
import { CHIP_LARGE, CHIP_OFF, CHIP_ON } from "@/components/chip-styles";
import { LPM_HEADING, LPM_TINT } from "@/components/vs/table-styles";
import { ComparisonColumnLabel } from "./comparison-column-label";
import { ComparisonPhoneCell } from "./comparison-phone-cell";
import type { ComparisonTableProps } from "./comparison-table";

export function ComparisonPhoneCards<Key extends string>({
  columns,
  rows,
}: ComparisonTableProps<Key>) {
  const labelId = useId();
  const [picked, setPicked] = useState<Key | null>(null);
  const shown = picked
    ? columns.filter(({ key }) => key === "lpm" || key === picked)
    : columns;
  const choices = [
    { key: null, label: "All" },
    ...columns.filter(({ key }) => key !== "lpm"),
  ];

  return (
    <div className="md:hidden">
      <p id={labelId} className="mb-2.5 text-[13px] font-medium text-gray-500 dark:text-gray-400">
        Compare lpm with
      </p>
      <div role="group" aria-labelledby={labelId} className="mb-5 flex flex-wrap gap-2">
        {choices.map(({ key, label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={picked === key}
            onClick={() => setPicked(key)}
            className={`${CHIP_LARGE} ${picked === key ? CHIP_ON : CHIP_OFF}`}
          >
            {label}
          </button>
        ))}
      </div>
      <ul className="space-y-3">
        {rows.map((row) => (
          <li
            key={row.label}
            className="overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800"
          >
            <div className="border-b border-gray-200 bg-gray-50/60 px-4 py-3 text-sm leading-snug text-gray-700 dark:border-gray-800 dark:bg-white/[0.02] dark:text-gray-300">
              {row.label}
            </div>
            <dl className="divide-y divide-gray-100 dark:divide-gray-800">
              {shown.map((column) => (
                <div
                  key={column.key}
                  className={`flex items-center justify-between gap-4 px-4 py-2.5 ${
                    column.key === "lpm" ? LPM_TINT : ""
                  }`}
                >
                  <dt
                    className={`shrink-0 text-[12px] ${
                      column.key === "lpm"
                        ? `font-semibold ${LPM_HEADING}`
                        : "text-gray-500 dark:text-gray-400"
                    }`}
                  >
                    <ComparisonColumnLabel column={column} />
                  </dt>
                  <dd className="min-w-0 text-right">
                    <ComparisonPhoneCell value={row[column.key]} />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
