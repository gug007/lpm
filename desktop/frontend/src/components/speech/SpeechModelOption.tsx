import { useSpeechPriceUnit } from "../../hooks/useSpeechPricing";
import { shortDate, speechPrice, type SpeechModel } from "../../speech";

// One model in the picker's list: its name and price (per the unit over the
// list) on the first line, what it's for (or when it stops working) under it.
export function SpeechModelOption({ model }: { model: SpeechModel }) {
  const unit = useSpeechPriceUnit();
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="flex min-w-0 items-center gap-2 leading-4">
        <span className="truncate text-[12.5px] text-[var(--text-primary)]">{model.label}</span>
        <span className="ml-auto shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
          {speechPrice(model.centsPerMinute, unit)}
        </span>
      </span>
      {model.retires ? (
        <span className="truncate text-[11px] leading-[14px] text-[var(--accent-amber-text)]">
          Stops working {shortDate(model.retires)}
        </span>
      ) : (
        <span className="truncate text-[11px] leading-[14px] text-[var(--text-muted)]">{model.blurb}</span>
      )}
    </span>
  );
}
