import { useSecondsClock } from "../hooks/useSecondsClock";
import type { LiveRun } from "../store/actionRuns";
import { formatElapsed } from "./backgroundRunToastText";

// The hover text of a button whose action still runs behind it: how long, and
// that a click brings the output back. It ticks only while it is up. `item`: the
// run is of an item in the button's menu, which only the spinner opens.
export function RunBehindHint({ run, item = false }: { run: LiveRun; item?: boolean }) {
  const now = useSecondsClock();
  const elapsed = formatElapsed(now - run.startedAt);
  return (
    <span className="tabular-nums">
      {item ? `${run.label} running for ${elapsed}` : `Running for ${elapsed}`}{" "}
      <span className="text-[var(--text-muted)]">{item ? "Click the spinner to show its output" : "Click to show its output"}</span>
    </span>
  );
}
