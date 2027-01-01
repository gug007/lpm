import { ChipToggles } from "./ChipToggles";

interface DependsOnPickerProps {
  options: string[];
  value: string[];
  onChange: (next: string[]) => void;
}

export function DependsOnPicker({ options, value, onChange }: DependsOnPickerProps) {
  if (options.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border)] px-4 py-3 text-[12px] text-[var(--text-muted)]">
        Add another service first to depend on it.
      </div>
    );
  }
  return <ChipToggles options={options} value={value} onChange={onChange} />;
}
