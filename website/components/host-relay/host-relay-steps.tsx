import { CHIP_LARGE, CHIP_OFF, CHIP_ON } from "@/components/chip-styles";
import { MotionToggle } from "@/components/home/paired-devices-pause";
import { STEPS } from "./host-relay-data";

export function HostRelaySteps({
  step,
  held,
  onToggle,
  onPick,
}: {
  step: number;
  held: boolean;
  onToggle: () => void;
  onPick: (step: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Steps of the story"
      className="mt-10 flex flex-wrap items-center justify-center gap-2"
    >
      <span className="flex justify-center max-sm:w-full">
        <MotionToggle paused={held} onToggle={onToggle} />
      </span>
      {STEPS.map((name, i) => (
        <button
          key={name}
          type="button"
          aria-current={i === step ? "step" : undefined}
          onClick={() => onPick(i)}
          className={`${CHIP_LARGE} cursor-pointer ${i === step ? CHIP_ON : CHIP_OFF}`}
        >
          {i + 1} · {name}
        </button>
      ))}
    </div>
  );
}
