import { useSecondsClock } from "../hooks/useSecondsClock";
import { shortDuration } from "../jobsFormat";
import type { TabCommandMark } from "../tabCommand";
import { CommandMarkIcon } from "./terminal/CommandMarkIcon";

/** A shell's command at the end of a row that lists its tab: for how long it has
 *  run, or how it ended and how long ago. */
export function TabCommandState({ mark, since }: { mark: TabCommandMark | null; since: number }) {
  const now = useSecondsClock();
  return (
    <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
      <CommandMarkIcon mark={mark} />
      {shortDuration(Math.max(0, now - since))}
    </span>
  );
}
