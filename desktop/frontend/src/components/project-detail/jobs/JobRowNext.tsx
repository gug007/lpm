import { pausedUntil } from "../../../jobsPause";
import { holdLabel, type JobNext } from "../../../jobStanding";
import { StatusChip } from "../../ui/StatusChip";

// What starts the automation next, as its row says it.
export function JobRowNext({ next }: { next: JobNext }) {
  if (next.kind === "manual") {
    return (
      <span title="Runs only when you start it">
        <StatusChip>Manual</StatusChip>
      </span>
    );
  }
  if (next.kind === "hold") {
    return (
      <span
        title={
          next.byCopy
            ? "It runs again once you remove the last run's copy"
            : "Its question holds every run until you answer or skip it"
        }
        className="font-medium text-[var(--text-secondary)]"
      >
        {holdLabel(next)}
      </span>
    );
  }
  if (next.kind === "paused") {
    return (
      <span
        title={`Every automation is paused ${pausedUntil(next) || "until you resume them"}`}
        className="font-medium text-[var(--text-secondary)]"
      >
        Paused
      </span>
    );
  }
  return (
    <>
      <span className="text-[var(--text-muted)]">Next run </span>
      <span className="font-medium tabular-nums text-[var(--text-secondary)]">{next.when}</span>
    </>
  );
}
