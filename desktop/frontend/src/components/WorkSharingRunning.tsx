import { useSecondsClock } from "../hooks/useSecondsClock";
import type { WorkCommand } from "../workSharing";
import { ChevronRightIcon } from "./icons";
import { clock } from "./mediaPreview";

// What a computer runs for the project, and for how long. Each opens its output.
export function WorkSharingRunning({
  running,
  readAt,
  shown,
  onShow,
}: {
  running: WorkCommand[];
  readAt: number;
  shown: number | null;
  onShow: (c: WorkCommand) => void;
}) {
  const since = Math.max(0, useSecondsClock() - readAt);
  return running.map((c) => (
    <button
      key={c.id}
      type="button"
      title={c.command}
      aria-label={`Output of ${c.command}`}
      aria-expanded={shown === c.id}
      onClick={() => onShow(c)}
      className="flex max-w-full items-center gap-0.5 text-[11px] leading-[15px] tabular-nums text-[var(--accent-blue-text)] hover:underline"
    >
      <span className="truncate">
        {clock((c.ranMs + since) / 1000)} · {c.command}
      </span>
      <span className="shrink-0 [&_svg]:h-3 [&_svg]:w-3">
        <ChevronRightIcon />
      </span>
    </button>
  ));
}
