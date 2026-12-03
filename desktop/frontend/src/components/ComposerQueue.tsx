import { useMemo } from "react";
import { ArrowUp, Pencil, X } from "lucide-react";
import { cancelScheduled, editScheduled, sendScheduledNow } from "../sendLater/actions";
import { promptPreview } from "../sendLater/preview";
import { queuedIn } from "../sendLater/queue";
import { useSendLater } from "../store/sendLater";

const ICON_BUTTON =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--composer-fg-muted)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// The prompts sent to this tab while its agent worked, held until it finishes:
// each can go back into the input, be taken off, or go into the turn now.
export function ComposerQueue({ historyKey, label }: { historyKey: string; label: string }) {
  const all = useSendLater((s) => s.items);
  const items = useMemo(() => queuedIn(all, historyKey), [all, historyKey]);
  if (items.length === 0) return null;
  return (
    <div className="mb-1.5 flex flex-col gap-0.5">
      <span className="px-1 pb-0.5 text-[11px] text-[var(--composer-fg-muted)]">
        {items.length} queued for when {label || "the agent"} is done
      </span>
      {items.map((item) => (
        <div
          key={item.id}
          className="flex min-w-0 items-center gap-1 rounded-lg bg-[color-mix(in_srgb,var(--text-primary)_5%,transparent)] py-0.5 pl-2.5 pr-1 text-[12.5px]"
        >
          <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">{promptPreview(item.text, 240)}</span>
          <button type="button" title="Edit" aria-label="Edit" onClick={() => void editScheduled(item)} className={ICON_BUTTON}>
            <Pencil size={12} />
          </button>
          <button type="button" title="Remove" aria-label="Remove" onClick={() => void cancelScheduled(item)} className={ICON_BUTTON}>
            <X size={13} />
          </button>
          <button
            type="button"
            onClick={() => sendScheduledNow(item)}
            className="flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 font-medium text-[var(--accent-blue-text,var(--accent-blue))] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)]"
          >
            <ArrowUp size={12} />
            Send now
          </button>
        </div>
      ))}
    </div>
  );
}
