import { useSpeechPriceUnit } from "../../hooks/useSpeechPricing";
import type { SpeechPriceUnit } from "../../speech";
import { saveSettings } from "../../store/settings";
import { SegmentedControl } from "../ui/SegmentedControl";

const UNITS: readonly { value: SpeechPriceUnit; label: string }[] = [
  { value: "minute", label: "Minute" },
  { value: "hour", label: "Hour" },
];

// Whether every speech price reads per minute or per hour.
export function SpeechPriceSwitch() {
  const unit = useSpeechPriceUnit();
  return (
    <div className="flex items-center justify-between gap-3 pr-0.5 pl-2.5">
      <span className="text-[11px] text-[var(--text-muted)]">Price per</span>
      <SegmentedControl
        variant="subtle"
        ariaLabel="Price per"
        value={unit}
        options={UNITS}
        onChange={(next) => void saveSettings({ speechPriceUnit: next })}
      />
    </div>
  );
}
