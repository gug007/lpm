import { TONE_DOT_CLASS } from "./jobsFormat";
import { CHECKS_FAILED_LABEL, runOutcomeTone, runTrouble } from "./jobRunOutcome";
import type { JobOccurrence } from "./jobsOccurrences";
import { formatClock, untilLabel } from "./scheduleBoard";

/** When a slot fires: "09:00", "~09:00" for a guess, or the window it's drawn from. */
export function slotTime({ at, untilAt, approximate }: JobOccurrence): string {
  if (untilAt !== undefined) return `${formatClock(at)}–${formatClock(untilAt)}`;
  return `${approximate ? "~" : ""}${formatClock(at)}`;
}

export const slotFailed = (occurrence: JobOccurrence): boolean =>
  occurrence.state === "ran" && runTrouble(occurrence.result, occurrence.verified) !== null;

export interface SlotOutcome {
  word: string;
  // Absent for a slot nothing ran in.
  dot?: string;
  failed?: boolean;
}

/** How a slot went or stands, in a word or two. */
export function slotOutcome(occurrence: JobOccurrence, now: number): SlotOutcome {
  switch (occurrence.state) {
    case "running":
      return { word: "Running", dot: "bg-[var(--accent-cyan)] motion-safe:animate-pulse" };
    case "due":
      return { word: `Due ${untilLabel(occurrence.at, now)}` };
    case "past":
      return { word: "No run" };
    case "paused":
      return { word: "Paused" };
    case "skipped":
      return { word: "Skipped" };
    case "off":
      return { word: "Off" };
    case "ran":
      return { word: ranWord(occurrence), dot: ranDot(occurrence), failed: slotFailed(occurrence) };
  }
}

const ranDot = ({ result, verified }: JobOccurrence) => TONE_DOT_CLASS[runOutcomeTone(result, verified)];

function ranWord({ result, verified }: JobOccurrence): string {
  const trouble = runTrouble(result, verified);
  if (trouble) return trouble === "checks-failed" ? CHECKS_FAILED_LABEL : "Failed";
  if (result === "canceled") return "Stopped";
  return runOutcomeTone(result, verified) === "warning" ? "Held" : "Done";
}
