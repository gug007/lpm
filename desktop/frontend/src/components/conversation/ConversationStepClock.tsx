import type { ReactNode } from "react";
import { useInSight } from "../../hooks/useInSight";
import { useSecondsClock } from "../../hooks/useSecondsClock";
import { formatDuration } from "../../jobsFormat";
import { useStepTones } from "./stepLine";

// How long something has been running, counted from when it started. It ticks
// only while it's seen.
export function ConversationStepClock({
  since,
  lead,
  covered,
  className = "",
}: {
  since: number;
  /** Before the time: what it's the time of. */
  lead?: ReactNode;
  /** Something is drawn over it. */
  covered?: boolean;
  className?: string;
}) {
  const [ref, seen] = useInSight<HTMLSpanElement>();
  useSecondsClock(!seen || covered);
  const tones = useStepTones();
  return (
    <span ref={ref} className={`${className} shrink-0 tabular-nums ${tones.note}`}>
      {lead}
      {formatDuration(Math.max(0, Math.floor((Date.now() - since) / 1000)))}
    </span>
  );
}
