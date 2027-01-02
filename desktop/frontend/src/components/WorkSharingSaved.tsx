import type { PERIODS, Period, SavedTime } from "../workHistory";
import { SegmentedControl } from "./ui/SegmentedControl";

// How long each computer worked in the picked period, which is what the time
// saved comes from.
export function WorkSharingSaved({
  saved,
  periods,
  period,
  onPeriod,
}: {
  saved: SavedTime;
  periods: typeof PERIODS;
  period: Period;
  onPeriod: (period: Period) => void;
}) {
  const { shares, detail } = saved;
  return (
    <div className="mx-3.5 mb-2 mt-0.5 flex flex-col gap-[9px] rounded-lg bg-[var(--bg-secondary)] p-[11px]">
      <SegmentedControl
        ariaLabel="Time saved"
        value={period}
        options={periods}
        onChange={onPeriod}
        fullWidth
        compact
        className="bg-[var(--bg-primary)]"
      />
      {shares.length > 0 && (
        <>
          <div aria-hidden className="flex h-2 shrink-0 gap-0.5 overflow-hidden rounded">
            {shares.map((s) => (
              <div key={s.id} className="min-w-1 basis-0" style={{ flexGrow: s.workMs, backgroundColor: s.color }} />
            ))}
          </div>
          <div className="flex flex-col gap-[3px] text-[12px] leading-[17px]">
            {shares.map((s) => (
              <div key={s.id} className="flex items-center gap-[7px]">
                <span className="h-[9px] w-[9px] shrink-0 rounded-[3px]" style={{ backgroundColor: s.color }} />
                <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">{s.name} worked</span>
                <span className="shrink-0 font-medium tabular-nums text-[var(--text-primary)]">{s.time}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="text-[11px] leading-[15px] text-[var(--text-secondary)]">{detail}</div>
    </div>
  );
}
