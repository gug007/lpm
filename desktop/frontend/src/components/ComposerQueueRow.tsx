import { useState, type KeyboardEvent } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowUp, ChevronDown, GripVertical, Pencil, X } from "lucide-react";
import { typedMessage } from "../conversation/agentsTray";
import { useIsTruncated } from "../hooks/useIsTruncated";
import { cancelScheduled, editScheduled, sendScheduledNow } from "../sendLater/actions";
import { promptPreview } from "../sendLater/preview";
import type { ScheduledPrompt } from "../store/sendLater";
import { QueuedPromptText } from "./QueuedPromptText";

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
  const [unfolded, setUnfolded] = useState(false);
  const text = typedMessage(item.text);
  const { ref: textRef, truncated } = useIsTruncated(`${unfolded}${text}`);
  const toggle = unfolded || truncated ? () => setUnfolded(!unfolded) : undefined;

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
      className={`flex min-w-0 gap-1 rounded-lg bg-[color-mix(in_srgb,var(--composer-fg)_5%,var(--terminal-bg))] py-0.5 pr-1 text-[12.5px] ${
        place ? "pl-1" : "pl-2.5"
      } ${unfolded ? "items-start" : "items-center"} ${isDragging ? "relative z-10 shadow-lg ring-1 ring-[var(--accent-blue)]" : ""}`}
    >
      {place && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...listeners}
          onKeyDown={onKeyDown}
          title="Drag to reorder"
          aria-label={`Move “${promptPreview(text, 40)}”, ${place.at} of ${place.of}. Press the up or down arrow.`}
          className="flex h-6 w-3.5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-[var(--composer-fg-muted)] hover:text-[var(--composer-fg)] active:cursor-grabbing"
        >
          <GripVertical aria-hidden size={12} />
        </button>
      )}
      <QueuedPromptText text={text} unfolded={unfolded} textRef={textRef} onToggle={toggle} />
      {toggle && (
        <button
          type="button"
          title={unfolded ? "Show less" : "Show all"}
          aria-label={unfolded ? "Show less" : "Show all"}
          aria-expanded={unfolded}
          onClick={toggle}
          className={ICON_BUTTON}
        >
          <ChevronDown aria-hidden size={13} className={unfolded ? "rotate-180" : undefined} />
        </button>
      )}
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
