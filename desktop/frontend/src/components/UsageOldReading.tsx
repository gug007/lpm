import type { ProviderLimits } from "../hooks/useAgentLimits";
import { lastReadText } from "./stats/limitsFormat";
import { UsageReadButton, type UsageReader } from "./UsageReadButton";

interface UsageOldReadingProps {
  data: ProviderLimits;
  now: number;
  reader?: UsageReader;
}

/** In place of the meters when a reading is old: how old, what it said then,
 *  and a way to read the account again. */
export function UsageOldReading({ data, now, reader }: UsageOldReadingProps) {
  const then = [
    data.weekly && `Weekly was ${Math.round(data.weekly.usedPercent)}%`,
    !data.noFiveHour && data.fiveHour && `5-hour was ${Math.round(data.fiveHour.usedPercent)}%`,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-1.5 pt-4">
      <p className="text-base font-medium text-[var(--text-secondary)]">{lastReadText(data.updatedAt, now)}</p>
      {then.length > 0 && <p className="text-xs text-[var(--text-muted)]">{then.join(" · ")} then.</p>}
      {reader && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <UsageReadButton reader={reader} large />
          <span className="text-[11px] text-[var(--text-muted)]">
            Claude reports usage only when it replies; this asks it for one short reply.
          </span>
        </div>
      )}
      {reader?.error && <p className="text-xs text-[var(--accent-red-text)]">{reader.error}</p>}
    </div>
  );
}
