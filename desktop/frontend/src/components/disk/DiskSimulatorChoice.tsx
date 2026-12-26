import { SegmentedControl } from "../ui/SegmentedControl";

export type SimulatorChoice = "delete" | "reset";

const CHOICES: readonly { value: SimulatorChoice; label: string }[] = [
  { value: "delete", label: "Delete" },
  { value: "reset", label: "Reset" },
];

const SAYS: Record<SimulatorChoice, string> = {
  delete: "Projects and scripts that use one by its name or ID stop finding it. Reset empties it and keeps both.",
  reset: "Each keeps its name and ID and starts like new. iOS downloads over 1 GB again for each one you open.",
};

/** Whether the ticked simulators go, or are only emptied. */
export function DiskSimulatorChoice({
  value,
  onChange,
}: {
  value: SimulatorChoice;
  onChange: (value: SimulatorChoice) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--border)] px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-[var(--text-primary)]">Simulators</span>
        <SegmentedControl ariaLabel="Delete or reset the simulators" value={value} options={CHOICES} onChange={onChange} />
      </div>
      <p>{SAYS[value]}</p>
    </div>
  );
}
