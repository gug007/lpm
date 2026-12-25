import { useState } from "react";
import { formatPercent } from "../../agentUsageFormat";
import { TEXT_ACTION } from "../ui/buttons";
import type { ModelRow } from "./modelRows";
import { formatUsd, standInFor } from "./statsCost";
import { providerMeta } from "./statsDerive";

const COLLAPSED_COUNT = 4;

function unpricedTitle(row: ModelRow): string {
  return `lpm doesn't know what this model costs. The API cost above counts it at ${standInFor(row.provider).name} prices.`;
}

interface ModelsListProps {
  rows: ModelRow[];
}

export function ModelsList({ rows }: ModelsListProps) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? rows : rows.slice(0, COLLAPSED_COUNT);

  return (
    <>
      <div className="mb-2 text-[12px] font-medium text-[var(--text-secondary)]">Models</div>
      <ul
        aria-label="Models"
        className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-5 gap-y-1 text-[12px]"
      >
        {shown.map((row) => {
          const meta = providerMeta(row.provider);
          return (
            <li key={row.key} className="col-span-3 grid grid-cols-subgrid items-center">
              <span className="flex min-w-0 items-center gap-2" title={row.ids.join(", ")}>
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                <span className="truncate text-[var(--text-primary)]">{row.name}</span>
                <span className="sr-only">, {meta.label}</span>
              </span>
              <span className="text-right tabular-nums text-[var(--text-muted)]">
                {row.share < 0.005 ? "<1%" : formatPercent(row.share)}
              </span>
              {row.cost === null ? (
                <span
                  title={unpricedTitle(row)}
                  className="cursor-help text-right text-[var(--text-muted)]"
                >
                  No known price
                </span>
              ) : (
                <span
                  title="Estimated at API list prices"
                  className="text-right font-medium tabular-nums text-[var(--text-primary)]"
                >
                  {row.cost < 0.005 ? "<$0.01" : formatUsd(row.cost)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {rows.length > COLLAPSED_COUNT && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className={`${TEXT_ACTION} -ml-1.5 mt-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]`}
        >
          {expanded ? "Show less" : `Show all (${rows.length})`}
        </button>
      )}
    </>
  );
}
