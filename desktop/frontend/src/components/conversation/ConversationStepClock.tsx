import { useSecondsClock } from "../../hooks/useSecondsClock";
import { formatDuration } from "../../jobsFormat";
import { useStepTones } from "./stepLine";

// How long a step has been running, counted from when the agent started it.
export function ConversationStepClock({ since, className = "ml-auto" }: { since: number; className?: string }) {
  useSecondsClock();
  const tones = useStepTones();
  return (
    <span className={`${className} shrink-0 tabular-nums ${tones.note}`}>
      {formatDuration(Math.max(0, Math.floor((Date.now() - since) / 1000)))}
    </span>
  );
}
