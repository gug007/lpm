import type { KeyboardEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowUp, GripVertical, Pencil, X } from "lucide-react";
import { cancelScheduled, editScheduled, sendScheduledNow } from "../sendLater/actions";
import { promptPreview } from "../sendLater/preview";
import type { ScheduledPrompt } from "../store/sendLater";

const ICON_BUTTON =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--composer-fg-muted)] hover:bg-[color-mix(in_srgb,var(--composer-fg)_8%,transparent)] hover:text-[var(--composer-fg)]";

interface ComposerQueueRowProps {
  item: ScheduledPrompt;
  // Its place, said by the grip; absent when it's the only one queued.
  place?: { at: number; of: number };
  onMove: (delta: -1 | 1) => void;
}

export function ComposerQueueRow({ item, place, onMove }: ComposerQueueRowProps) {
  const { listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: !place,
  });
  const text = promptPreview(item.text, 240);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    onMove(e.key === "ArrowUp" ? -1 : 1);
  };

  return (
    <div
      ref={setNodeRef}
      role="listitem"
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex min-w-0 items-center gap-1 rounded-lg bg-[color-mix(in_srgb,var(--composer-fg)_5%,var(--terminal-bg))] py-0.5 pr-1 text-[12.5px] ${
        place ? "pl-1" : "pl-2.5"
      } ${isDragging ? "relative z-10 shadow-lg ring-1 ring-[var(--accent-blue)]" : ""}`}
    >
      {place && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...listeners}
          onKeyDown={onKeyDown}
          title="Drag to reorder"
          aria-label={`Move “${promptPreview(item.text, 40)}”, ${place.at} of ${place.of}. Press the up or down arrow.`}
          className="flex h-6 w-3.5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-[var(--composer-fg-muted)] hover:text-[var(--composer-fg)] active:cursor-grabbing"
        >
          <GripVertical aria-hidden size={12} />
        </button>
      )}
      <span className="min-w-0 flex-1 truncate text-[var(--composer-fg)]">{text}</span>
      <button type="button" title="Edit" aria-label="Edit" onClick={() => void editScheduled(item)} className={ICON_BUTTON}>
        <Pencil size={12} />
      </button>
      <button type="button" title="Remove" aria-label="Remove" onClick={() => void cancelScheduled(item)} className={ICON_BUTTON}>
        <X size={13} />
      </button>
      <button
        type="button"
        onClick={() => sendScheduledNow(item)}
        className="flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 font-medium text-[var(--accent-blue-text)] hover:bg-[color-mix(in_srgb,var(--composer-fg)_8%,transparent)]"
      >
        <ArrowUp size={12} />
        Send now
      </button>
    </div>
  );
}
