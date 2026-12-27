import { AlarmClock } from "lucide-react";
import { useNow } from "../hooks/useNow";
import { withRepeat } from "../sendLater/repeat";
import { shortWhenLabel } from "../sendLater/time";
import type { ScheduledPrompt } from "../store/sendLater";

function whenText(item: ScheduledPrompt, now: number): string {
  const at = shortWhenLabel(item.dueAt, now);
  if (item.state === "due") return `was due ${at}, goes out once you save`;
  if (item.state === "missed") return `missed ${at}`;
  return withRepeat(at, item.repeatMs);
}

// Over the input while it changes a prompt that stays on the schedule: when
// that prompt goes out, and the way to leave it as it was.
export function ScheduledEditBar({ item, onCancel }: { item: ScheduledPrompt; onCancel: () => void }) {
  const now = useNow(true, 60_000);
  return (
    <div className="mb-1.5 flex min-w-0 items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--composer-fg)_5%,var(--terminal-bg))] py-[3px] pl-2.5 pr-1 text-[12.5px]">
      <AlarmClock aria-hidden size={13} strokeWidth={1.75} className="shrink-0 text-[var(--accent-blue-text)]" />
      <span role="status" className="min-w-0 flex-1 truncate text-[var(--composer-fg)]">
        Editing · {whenText(item, now)}
      </span>
      <button
        type="button"
        onClick={onCancel}
        title="Leave the prompt as it was, on its schedule"
        className="h-6 shrink-0 rounded-md px-2 text-[12px] text-[var(--composer-fg-muted)] hover:bg-[color-mix(in_srgb,var(--composer-fg)_8%,transparent)] hover:text-[var(--composer-fg)]"
      >
        Cancel
      </button>
    </div>
  );
}
