import { useSecondsClock } from "../hooks/useSecondsClock";
import type { WorkCommand } from "../workSharing";
import { formatDuration } from "./mediaPreview";

// What a computer runs for the project, and for how long.
export function WorkSharingRunning({ running, readAt }: { running: WorkCommand[]; readAt: number }) {
  const since = Math.max(0, useSecondsClock() - readAt);
  const time = (c: WorkCommand) => formatDuration((c.ranMs + since) / 1000) || "0:00";
  const longest = running.reduce((a, b) => (b.ranMs > a.ranMs ? b : a));
  return (
    <div
      title={running.map((c) => c.command).join("\n")}
      className="truncate text-[11px] leading-[15px] tabular-nums text-[var(--accent-blue-text)]"
    >
      {time(longest)} · {running.length > 1 ? `${running.length} commands` : longest.command}
    </div>
  );
}
