import { useMemo } from "react";
import { cronFrequency, cronRelative } from "../../../../cronDescribe";
import { nextCronRuns, type CronSpec } from "../../../../cronExpr";
import { clockIn, hereTime, type HostZone } from "../../../../hostZone";
import { slotDate } from "../../../../jobsFirstRun";

const SHOWN = 4;

// The next few runs the line makes and how busy it is, or why there are none.
// By the clock of `zone` for a line that runs on a computer with another one,
// each with its time here in place of how long until it.
export function CronNextRunsCard({ spec, zone }: { spec: CronSpec | null; zone?: HostZone }) {
  const { runs, frequency, now } = useMemo(() => {
    const now = Math.floor(Date.now() / 1000);
    if (!spec) return { runs: [], frequency: "", now };
    return { runs: nextCronRuns(spec, now, SHOWN, zone), frequency: cronFrequency(spec, now), now };
  }, [spec, zone]);

  return (
    <div className="rounded-xl bg-[var(--bg-secondary)]/40 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3 pb-2">
        <span className="text-[13px] font-semibold text-[var(--text-primary)]">Next runs</span>
        <span className="text-[12px] text-[var(--text-muted)]">{frequency}</span>
      </div>
      {runs.length === 0 ? (
        <div className="border-t border-[var(--border)]/70 py-1.5 text-[13px] text-[var(--text-muted)]">
          {spec ? "Never matches a real date" : "Waiting for a valid cron line"}
        </div>
      ) : (
        runs.map((at) => {
          const here = hereTime(at, undefined, zone);
          return (
            <div
              key={at}
              className="flex items-baseline gap-3 border-t border-[var(--border)]/70 py-1.5 text-[13px] tabular-nums"
            >
              <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
                {slotDate(at, new Date(now * 1000), zone)}
              </span>
              <span className="font-medium text-[var(--text-primary)]">{clockIn(at, zone)}</span>
              <span className={`text-right text-[var(--text-muted)] ${here ? "" : "w-20"}`}>
                {here ? `(${here} here)` : cronRelative(at, now)}
              </span>
            </div>
          );
        })
      )}
    </div>
  );
}
