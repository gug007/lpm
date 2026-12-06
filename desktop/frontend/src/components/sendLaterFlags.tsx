import { Clock3, Sun } from "lucide-react";
import { clockLabel, dayLabel } from "../sendLater/time";
import type { TimelineFlag } from "./SendLaterTimeline";

const ICON = { size: 11, strokeWidth: 1.75 } as const;

/** The timeline's flags for `dayMarks`: the end of the working day while it's
 *  ahead, and the next working morning. */
export function dayFlags(
  marks: { evening: number | null; morning: number },
  now: number,
): { evening: TimelineFlag | null; morning: TimelineFlag } {
  return {
    evening:
      marks.evening === null
        ? null
        : { key: "evening", t: marks.evening, label: clockLabel(marks.evening), icon: <Clock3 {...ICON} />, title: "End of the working day" },
    morning: {
      key: "morning",
      t: marks.morning,
      label: `${dayLabel(marks.morning, now)} ${clockLabel(marks.morning)}`,
      icon: <Sun {...ICON} />,
    },
  };
}

// The choice chips under the line, and the button that commits the time.
export const CHOICE_CHIP =
  "flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 text-[11px] transition-colors";
export const CHOICE_CHIP_ON = "border-[var(--accent-blue)] bg-[var(--accent-blue)]/15 text-[var(--text-primary)]";
export const CHOICE_CHIP_OFF =
  "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";
export const COMMIT_BUTTON =
  "flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--accent-blue)] px-3 text-[12px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-90 disabled:opacity-40";
